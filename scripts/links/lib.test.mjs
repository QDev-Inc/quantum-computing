import test from "node:test";
import assert from "node:assert/strict";
import { classify, classifyError, extractLinks, summarize } from "./lib.mjs";

test("extractLinks finds markdown links and autolinks, once each", () => {
  const md = [
    "See [the paper](https://arxiv.org/abs/1411.4028) and [again](https://arxiv.org/abs/1411.4028).",
    'A [titled link](https://example.org/a "A title") and <https://example.org/b>.',
    "An in-site [link](/glossary/qubit) and an [anchor](#top) are not outside links.",
  ].join("\n");
  assert.deepEqual(extractLinks(md).sort(), [
    "https://arxiv.org/abs/1411.4028",
    "https://example.org/a",
    "https://example.org/b",
  ]);
});

test("extractLinks ignores links inside fenced code", () => {
  const md = "```python\n# [docs](https://example.org/in-code)\n```\n[real](https://example.org/real)\n";
  assert.deepEqual(extractLinks(md), ["https://example.org/real"]);
});

test("classify fails only what is certainly gone", () => {
  assert.equal(classify(200), "ok");
  assert.equal(classify(301), "ok");
  assert.equal(classify(404), "dead");
  assert.equal(classify(410), "dead");
  // A host that blocks or throttles scripts still serves people.
  for (const status of [401, 403, 429, 500, 503]) assert.equal(classify(status), "unverified");
});

test("classifyError treats only a missing host as dead", () => {
  assert.equal(classifyError("ENOTFOUND"), "dead");
  for (const code of ["ETIMEDOUT", "ECONNRESET", "UND_ERR_CONNECT_TIMEOUT", undefined]) {
    assert.equal(classifyError(code), "unverified");
  }
});

test("summarize groups by verdict and sorts by address", () => {
  const s = summarize([
    { url: "https://b.example", verdict: "dead" },
    { url: "https://a.example", verdict: "dead" },
    { url: "https://c.example", verdict: "ok" },
    { url: "https://d.example", verdict: "unverified" },
  ]);
  assert.deepEqual(s.dead.map((r) => r.url), ["https://a.example", "https://b.example"]);
  assert.equal(s.ok.length, 1);
  assert.equal(s.unverified.length, 1);
});
