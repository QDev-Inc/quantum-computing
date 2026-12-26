// node --test scripts/lib/site-switches.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isSalesOpen, isTutorMetered } from "./site-switches.mjs";

const lib = (name) => readFileSync(fileURLToPath(new URL(`../../web/src/lib/${name}`, import.meta.url)), "utf8");
const body = (source, name) => source.split(`export function ${name}(`)[1].split("\n}")[0];
const settings = (text) => [...text.matchAll(/process\.env\.(NEXT_PUBLIC_\w+)/g)].map((m) => m[1]);

/** The settings a switch reads here: those that turn it off when they are missing. */
function needs(isOn) {
  const all = {};
  const seen = new Proxy(all, { get: (_t, name) => (all[name] = "1") });
  assert.equal(isOn(seen), true);
  const names = Object.keys(all);
  for (const name of names) assert.equal(isOn({ ...all, [name]: "" }), false, name);
  return names.sort();
}

test("each switch needs exactly the settings the site needs", () => {
  const live = lib("live-features.ts");
  const billing = lib("billing-client.ts");
  const signIn = settings(body(lib("auth-config.ts"), "cognitoConfig"));
  assert.equal(signIn.length, 4);

  const tutor = body(live, "isTutorMetered");
  assert.match(tutor, /isAuthConfigured\(\)/);
  assert.deepEqual(needs(isTutorMetered), [...settings(tutor), ...signIn].sort());

  const sales = body(live, "isSalesOpen");
  assert.match(sales, /isBillingConfigured\(\)/);
  assert.match(body(billing, "isBillingConfigured"), /billingUrl\(\) !== null && isAuthConfigured\(\)/);
  assert.deepEqual(needs(isSalesOpen), [...settings(sales), ...settings(body(billing, "billingUrl")), ...signIn].sort());
});

test("the two that must be exactly 1 are off at any other value", () => {
  const all = Object.fromEntries([...needs(isTutorMetered), ...needs(isSalesOpen)].map((name) => [name, "1"]));
  for (const value of ["0", "true", " 1"]) {
    assert.equal(isTutorMetered({ ...all, NEXT_PUBLIC_TUTOR_METERED: value }), false);
    assert.equal(isSalesOpen({ ...all, NEXT_PUBLIC_SALES_OPEN: value }), false);
  }
});
