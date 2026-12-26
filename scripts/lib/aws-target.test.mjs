// pinAwsAccount, against a stand-in `aws` on PATH. It decides which AWS account
// receives a signing secret, and it exits the process, so each case runs in a
// child. No credentials and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MODULE = join(dirname(fileURLToPath(import.meta.url)), "aws-target.mjs");
const RIGHT = "1".repeat(12);
const WRONG = "2".repeat(12);

const dir = mkdtempSync(join(tmpdir(), "aws-target-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
// The organization knows one account, "Billing Home". STS answers STUB_ACTUAL.
writeFileSync(
  join(dir, "aws"),
  `#!/bin/sh
case "$*" in
  *organizations*) [ -n "$STUB_ORG_FAILS" ] && { echo "Token has expired for ${WRONG}" >&2; exit 255; }
    case "$*" in *"Name=='Billing Home'"*) echo ${RIGHT} ;; esac ;;
  *sts*) echo "$STUB_ACTUAL" ;;
esac
`
);
chmodSync(join(dir, "aws"), 0o755);

function pin(accountName, env = {}) {
  const clean = { ...process.env };
  for (const k of ["QL_AWS_PROFILE", "QL_ORG_PROFILE", "QL_EXPECT_ACCOUNT"]) delete clean[k];
  const arg = JSON.stringify(accountName === undefined ? {} : { accountName });
  const code = `const { pinAwsAccount } = await import(${JSON.stringify(MODULE)});
    pinAwsAccount(${arg}); console.log("PINNED " + process.env.AWS_PROFILE);`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
    encoding: "utf8",
    env: { ...clean, PATH: `${dir}${delimiter}${process.env.PATH}`, AWS_PROFILE: "ambient", QL_AWS_PROFILE: "billing", STUB_ACTUAL: RIGHT, ...env },
  });
  return { status: r.status, out: r.stdout + r.stderr, pinned: r.stdout.includes("PINNED billing") };
}

const refused = (r, why) => {
  assert.equal(r.status, 1, r.out);
  assert.equal(r.pinned, false);
  assert.match(r.out, why);
  assert.doesNotMatch(r.out, /\d{12}/, "an account id was printed");
};

test("the named account is accepted when the organization and STS agree", () => {
  const r = pin("Billing Home");
  assert.equal(r.status, 0, r.out);
  assert.ok(r.pinned, "AWS_PROFILE must become the chosen profile, not the shell's");
  assert.match(r.out, /Billing Home verified by name/);
  assert.doesNotMatch(r.out, /\d{12}/);
});

test("a profile that reaches a different account is refused", () => {
  refused(pin("Billing Home", { STUB_ACTUAL: WRONG }), /different account than "Billing Home"/);
});

test("no account is built in: naming none is refused", () => {
  refused(pin(undefined), /nothing says which AWS account/);
});

test("the shell's AWS_PROFILE is never used as the choice", () => {
  refused(pin("Billing Home", { QL_AWS_PROFILE: "" }), /no AWS profile named/);
});

test("a name the organization does not list, and an unreadable organization, are refused", () => {
  refused(pin("Somebody Else"), /does not list exactly one account/);
  refused(pin("Billing Home", { STUB_ORG_FAILS: "1" }), /could not read the organization/);
});

test("QL_EXPECT_ACCOUNT proves the account by id when no name is given", () => {
  const r = pin(undefined, { QL_EXPECT_ACCOUNT: RIGHT });
  assert.equal(r.status, 0, r.out);
  assert.ok(r.pinned);
  refused(pin(undefined, { QL_EXPECT_ACCOUNT: RIGHT, STUB_ACTUAL: WRONG }), /different account than QL_EXPECT_ACCOUNT/);
  refused(pin(undefined, { QL_EXPECT_ACCOUNT: "12" }), /not a 12-digit account id/);
});

test("given both, both must agree", () => {
  assert.equal(pin("Billing Home", { QL_EXPECT_ACCOUNT: RIGHT }).status, 0);
  refused(pin("Billing Home", { QL_EXPECT_ACCOUNT: WRONG }), /different account than QL_EXPECT_ACCOUNT/);
});

test("a name that could alter the query is refused", () => {
  refused(pin("x'] || [?Name!='"), /not an AWS account name/);
});
