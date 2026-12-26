// node --test scripts/pricing/check-sales-copy.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CLOSED_STORE_PHRASES, contradictions, PRICING_FILES } from "./check-sales-copy.mjs";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "web");
const source = (path) => readFileSync(join(WEB, path), "utf8");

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
  for (const phrase of CLOSED_STORE_PHRASES) {
    assert.ok(copy.includes(phrase), `"${phrase}" is no longer in the copy: take it off CLOSED_STORE_PHRASES`);
    assert.doesNotMatch(phrase, /['"&<>]/, "HTML would escape it and the check would miss it");
  }
});

test("an open store with any one of the phrases, in any copy of the page, is refused", () => {
  for (const phrase of CLOSED_STORE_PHRASES) {
    for (const bad of PRICING_FILES) {
      const dir = build((file) => (file === bad ? `<p>${phrase}</p>` : "<p>ok</p>"));
      assert.deepEqual(contradictions(dir, "1"), [`${bad}: "${phrase}"`]);
    }
  }
});

test("an open store with corrected copy passes, and a missing page does not", () => {
  assert.deepEqual(contradictions(build(() => "<p>Credits pay for AI tutor questions.</p>"), "1"), []);
  assert.equal(contradictions(mkdtempSync(join(tmpdir(), "empty-")), "1").length, PRICING_FILES.length);
});

test("a closed store is never touched, whatever the page says and whether or not it exists", () => {
  const dir = build(() => CLOSED_STORE_PHRASES.join(" "));
  for (const value of [undefined, "", "0", "true"]) assert.deepEqual(contradictions(dir, value), []);
  assert.deepEqual(contradictions("/nowhere", undefined), []);
});

test("the web build runs it, after the agent copies are written", () => {
  const { postbuild } = JSON.parse(source("package.json")).scripts;
  assert.match(postbuild, /build-agent-files\.mjs && node \.\.\/scripts\/pricing\/check-sales-copy\.mjs$/);
});
