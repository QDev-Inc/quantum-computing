/**
 * What `npm run deploy` does, with stand-ins for `aws`, `sam` and `node` on PATH
 * that only write down how they were called. Nothing is built and no account is
 * reached.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./deploy.mjs", import.meta.url));
const GRANT = fileURLToPath(new URL("./grant-oac.sh", import.meta.url));
const ACCOUNT = "111122223333"; // AWS's own documentation example
const OTHER = "444455556666";

function run(command, args, { env = {}, reaches = ACCOUNT, checkFails = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "tutor-deploy-"));
  try {
    const log = join(dir, "calls");
    writeFileSync(log, "");
    const stub = (name, body) => {
      writeFileSync(join(dir, name), `#!/bin/sh\necho "${name} $*" >> "${log}"\n${body}\n`);
      chmodSync(join(dir, name), 0o755);
    };
    stub("aws", `case "$*" in *list-accounts*) echo ${ACCOUNT};; *get-caller-identity*) echo ${reaches};; esac`);
    stub("sam", "exit 0");
    stub("node", checkFails ? 'case "$*" in *deploy-check*) exit 1;; esac' : "exit 0");
    const res = spawnSync(command, args, {
      encoding: "utf8",
      env: { PATH: `${dir}:/usr/bin:/bin`, AWS_PROFILE: "whatever-the-shell-has", ...env },
    });
    return { status: res.status, out: res.stdout + res.stderr, calls: readFileSync(log, "utf8").trim().split("\n") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const deploy = (args, options) => run(process.execPath, [SCRIPT, ...args], options);
const named = { env: { QL_AWS_PROFILE: "qdev" } };

test("it refuses without a profile, without a named account, and for the wrong account", () => {
  for (const [args, options] of [
    [["--aws-account", "Any"], {}],
    [[], named],
    [["--aws-account"], named],
    [["--aws-account", "Any"], { ...named, reaches: OTHER }],
    [["--aws-account", "Any", "--profile", "other"], named],
  ]) {
    const { status, out, calls } = deploy(args, options);
    assert.equal(status, 1, JSON.stringify(args));
    assert.match(out, /REFUSING/);
    assert.ok(!calls.some((c) => /^(sam|node) /.test(c)), "nothing may be built or deployed");
  }
});

test("it rebuilds and checks the lesson text, then deploys with the checked profile", () => {
  const { status, calls } = deploy(["--aws-account", "Any", "--stack-name", "quantum-tutor"], named);
  assert.equal(status, 0);
  assert.deepEqual(calls.filter((c) => !c.startsWith("aws ")), [
    "node ../../scripts/build_tutor_corpus.mjs",
    "node deploy-check.mjs",
    "sam build",
    "sam deploy --profile qdev --stack-name quantum-tutor",
  ]);
});

test("a failed check stops the deploy", () => {
  const { status, calls } = deploy(["--aws-account", "Any"], { ...named, checkFails: true });
  assert.equal(status, 1);
  assert.ok(!calls.some((c) => c.startsWith("sam ")));
});

test("the edge grant names its account the same way, and prints no account number", () => {
  const env = { QL_AWS_PROFILE: "qdev", DISTRIBUTION_ID: "E123ABC" };
  for (const [extra, reaches] of [[{}, ACCOUNT], [{ AWS_ACCOUNT_NAME: "Any" }, OTHER]]) {
    const { status, calls } = run("bash", [GRANT], { env: { ...env, ...extra }, reaches });
    assert.equal(status, 1);
    assert.ok(!calls.some((c) => c.includes("add-permission")));
  }
  for (const extra of [{ AWS_ACCOUNT_NAME: "Any" }, { QL_EXPECT_ACCOUNT: ACCOUNT }]) {
    const { status, out, calls } = run("bash", [GRANT], { env: { ...env, ...extra } });
    assert.equal(status, 0, out);
    assert.equal(calls.filter((c) => c.includes("add-permission")).length, 2);
    assert.doesNotMatch(out, /\d{12}/);
  }
});
