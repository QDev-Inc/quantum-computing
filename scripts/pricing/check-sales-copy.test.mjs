// node --test scripts/pricing/check-sales-copy.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CLOSED_STORE_PHRASES, contradictions, NOT_ON_SALE_YET_PHRASES, PRICING_FILES } from "./check-sales-copy.mjs";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "web");
const source = (path) => readFileSync(join(WEB, path), "utf8");

const SIGN_IN = {
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_Pool",
  NEXT_PUBLIC_COGNITO_CLIENT_ID: "client",
  NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
  NEXT_PUBLIC_AWS_REGION: "us-east-2",
};
const OPEN = {
  ...SIGN_IN,
  NEXT_PUBLIC_SALES_OPEN: "1",
  NEXT_PUBLIC_BILLING_URL: "https://billing.example/",
  NEXT_PUBLIC_TUTOR_URL: "https://tutor.example/",
  NEXT_PUBLIC_TUTOR_METERED: "1",
};
const PHRASES = [...CLOSED_STORE_PHRASES, ...NOT_ON_SALE_YET_PHRASES];

function build(text) {
  const dir = mkdtempSync(join(tmpdir(), "sales-copy-"));
  for (const file of PRICING_FILES) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text(file));
  }
  return dir;
}

test("every phrase is still in the copy, so the check has something to find", () => {
  const copy = ["src/i18n/locales/en.ts", "src/i18n/locales/es.ts", "src/lib/agent/pages.json"].map(source).join("\n");
  for (const phrase of PHRASES) {
    assert.ok(copy.includes(phrase), `"${phrase}" is no longer in the copy: take it off its list`);
    assert.doesNotMatch(phrase, /['"&<>]/, "HTML would escape it and the check would miss it");
  }
});

test("an open store with any one of the phrases, in any copy of the page, is refused", () => {
  for (const phrase of PHRASES) {
    for (const bad of PRICING_FILES) {
      const dir = build((file) => (file === bad ? `<p>${phrase}</p>` : "<p>ok</p>"));
      assert.deepEqual(contradictions(dir, OPEN), [`${bad}: "${phrase}"`]);
    }
  }
});

test("an open store with corrected copy passes, and a missing page does not", () => {
  assert.deepEqual(contradictions(build(() => "<p>Credits pay for AI tutor questions.</p>"), OPEN), []);
  assert.equal(contradictions(mkdtempSync(join(tmpdir(), "empty-")), OPEN).length, PRICING_FILES.length);
});

test("an open store without the metered tutor is refused, whatever its pages say", () => {
  const dir = build(() => "<p>Credits pay for AI tutor questions.</p>");
  for (const value of [undefined, "", "0", "true"]) {
    const found = contradictions(dir, { ...OPEN, NEXT_PUBLIC_TUTOR_METERED: value });
    assert.equal(found.length, 1);
    assert.match(found[0], /NEXT_PUBLIC_TUTOR_METERED/);
  }
});

test("an open store is refused when a setting it needs is missing, and the setting is named", () => {
  const dir = build(() => "<p>Credits pay for AI tutor questions.</p>");
  for (const name of Object.keys(OPEN).filter((n) => n !== "NEXT_PUBLIC_SALES_OPEN")) {
    const found = contradictions(dir, { ...OPEN, [name]: "" });
    assert.equal(found.length, 1, name);
    assert.ok(found[0].includes(name), found[0]);
  }
});

test("a closed store is never touched, whatever the page says and whether or not it exists", () => {
  const dir = build(() => PHRASES.join(" "));
  for (const value of [undefined, "", "0", "true"]) {
    assert.deepEqual(contradictions(dir, { NEXT_PUBLIC_SALES_OPEN: value }), []);
  }
  assert.deepEqual(contradictions("/nowhere", {}), []);
});

test("the web build runs it, after the agent copies are written", () => {
  const { postbuild } = JSON.parse(source("package.json")).scripts;
  assert.match(postbuild, /build-agent-files\.mjs && node \.\.\/scripts\/pricing\/check-sales-copy\.mjs$/);
});
