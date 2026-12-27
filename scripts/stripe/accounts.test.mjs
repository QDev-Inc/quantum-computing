// A retired Stripe account id must not come back.
//
// It is not a hypothetical: a sandbox id that was never provisioned sat in the
// Makefile, a usage header and CLAUDE.md for weeks. Every script asserts
// --expect-account, so the documented commands failed closed, which meant the
// two parity guards were never run against the sandbox at all. Since then Learn
// has moved to a different Stripe account altogether, so the ids that were right
// before are wrong now too.
//
// Zero dependencies: a walk over source text plus the constants module, so
// `node --test` needs no node_modules and nothing to install.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import {
  LIVE_ACCOUNT,
  SANDBOX_ACCOUNT,
  RETIRED_ACCOUNTS,
  resolveAccount,
  writeTarget,
} from "./lib/accounts.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// Where an operator reads a command from, plus the code that runs it. Bounded on
// purpose: a full-repo walk would spend its time in build output.
const SCANNED = ["Makefile", "CLAUDE.md", "scripts", "lambda", "docs"];
const SKIP_DIRS = new Set(["node_modules", ".git", ".aws-sam", "dist", "coverage"]);

function* files(path) {
  const st = statSync(path);
  if (st.isFile()) {
    yield path;
    return;
  }
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      yield* files(join(path, entry.name));
    } else if (entry.isFile()) {
      yield join(path, entry.name);
    }
  }
}

/**
 * Dated records of what was true when they were written. Nobody follows a
 * command in one, and rewriting an audit's evidence would falsify it. A file
 * belongs here only for that reason: a document with steps an operator still
 * runs gets corrected instead.
 */
const HISTORICAL = [
  join("docs", "billing-cutover-runbook.md"),
  join("docs", "codebase-audit-2026-08-16.md"),
  join("docs", "feature-optimization.md"),
];

const namesRetired = (text) => RETIRED_ACCOUNTS.some((id) => text.includes(id));

test("no retired account id survives in anything an operator still follows", () => {
  const offenders = [];
  for (const root of SCANNED) {
    for (const file of files(join(REPO, root))) {
      const rel = relative(REPO, file);
      // The constants module is where retired ids are recorded.
      if (rel === join("scripts", "stripe", "lib", "accounts.mjs")) continue;
      if (HISTORICAL.includes(rel)) continue;
      let src;
      try {
        src = readFileSync(file, "utf8");
      } catch {
        continue; // unreadable or binary; nothing to match anyway
      }
      src.split("\n").forEach((line, i) => {
        if (namesRetired(line)) offenders.push(`${rel}:${i + 1}`);
      });
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `retired Stripe account id in: ${offenders.join(", ")}. Use the aliases, or LIVE_ACCOUNT from lib/accounts.mjs.`
  );
});

test("every historical exemption is still needed", () => {
  // An exemption that outlives its reason is a hole nobody can see.
  for (const rel of HISTORICAL) {
    assert.ok(namesRetired(readFileSync(join(REPO, rel), "utf8")), `${rel} names no retired id; drop the exemption`);
  }
});

test("live and sandbox are different accounts, and neither is retired", () => {
  assert.notEqual(LIVE_ACCOUNT, SANDBOX_ACCOUNT);
  assert.match(LIVE_ACCOUNT, /^acct_[A-Za-z0-9]+$/);
  // The sandbox may be unrecorded (null). It may not be a placeholder string:
  // that would pass for an id everywhere a missing one is refused.
  if (SANDBOX_ACCOUNT !== null) assert.match(SANDBOX_ACCOUNT, /^acct_[A-Za-z0-9]+$/);
  for (const id of [LIVE_ACCOUNT, SANDBOX_ACCOUNT]) assert.ok(!RETIRED_ACCOUNTS.includes(id));
});

test("the retired list is complete and well formed", () => {
  assert.equal(new Set(RETIRED_ACCOUNTS).size, 3);
  for (const id of RETIRED_ACCOUNTS) assert.match(id, /^acct_[A-Za-z0-9]+$/);
});

const BEFORE = { live: "acct_live", sandbox: null };
const AFTER = { live: "acct_live", sandbox: "acct_box" };

test("the live alias resolves to the recorded id and an explicit id passes through", () => {
  assert.equal(resolveAccount("live"), LIVE_ACCOUNT);
  assert.equal(resolveAccount(LIVE_ACCOUNT), LIVE_ACCOUNT);
  assert.equal(resolveAccount(undefined), undefined);
});

test("the sandbox alias fails closed until the id is recorded, and says where", () => {
  assert.throws(() => resolveAccount("sandbox", BEFORE), /not recorded yet.*scripts\/stripe\/lib\/accounts\.mjs/s);
  assert.equal(resolveAccount("sandbox", AFTER), "acct_box");
  // And the real module behaves as one of the two.
  if (SANDBOX_ACCOUNT === null) assert.throws(() => resolveAccount("sandbox"), /not recorded yet/);
  else assert.equal(resolveAccount("sandbox"), SANDBOX_ACCOUNT);
});

test("every retired id is refused before it ever reaches Stripe", () => {
  // Sending it would produce a WRONG ACCOUNT refusal too, but this one says what
  // to use instead, which is the difference between fixing the command and
  // weakening the guard.
  for (const id of RETIRED_ACCOUNTS) assert.throws(() => resolveAccount(id), /retired Stripe account/);
});

const target = (over, accounts = AFTER) =>
  writeTarget({ key: "sk_test_x", expectAccount: "acct_box", ...over }, accounts);

test("a run with no write flag is a dry run, in both modes", () => {
  assert.deepEqual(target({}), { mode: "sandbox", write: false });
  assert.deepEqual(target({ key: "sk_live_x", expectAccount: "acct_live" }), { mode: "live", write: false });
});

test("each mode has its own write flag, and the other one never works", () => {
  assert.deepEqual(target({ apply: true }), { mode: "sandbox", write: true });
  assert.deepEqual(target({ key: "rk_live_x", expectAccount: "acct_live", confirmLive: true }), { mode: "live", write: true });
  assert.throws(() => target({ key: "sk_live_x", expectAccount: "acct_live", apply: true }), /needs --confirm-live/);
  assert.throws(() => target({ confirmLive: true }), /test key/);
});

test("a key is refused beside any account but the one recorded for its mode", () => {
  assert.throws(() => target({ key: "sk_live_x", confirmLive: true }), /LIVE key.*acct_box is not/);
  assert.throws(() => target({ key: "sk_live_x", expectAccount: "acct_other", confirmLive: true }), /LIVE key/);
  assert.throws(() => target({ expectAccount: "acct_live", apply: true }), /names the LIVE account/);
  assert.throws(() => target({ expectAccount: "acct_other", apply: true }), /not the recorded sandbox/);
});

test("nothing can be written to a sandbox that is not recorded, even by its full id", () => {
  assert.throws(() => target({ apply: true }, BEFORE), /not recorded yet/);
});

test("anything that is not a Stripe secret key is refused, and never echoed", () => {
  for (const key of [undefined, "", "pk_live_abc", "whsec_abc", "op://vault/item"]) {
    assert.throws(
      () => target({ key }),
      (err) => /not a Stripe secret key/.test(err.message) && !(key && err.message.includes(key))
    );
  }
});
