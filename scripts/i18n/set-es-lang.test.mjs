// node --test scripts/i18n/set-es-lang.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { run, setSpanishLang, spanishPages } from "./set-es-lang.mjs";

const PAGE =
  '<!DOCTYPE html><html lang="en" data-theme="light"><body><p lang="en">x</p></body></html>';

function exportDir(files) {
  const dir = mkdtempSync(join(tmpdir(), "es-lang-"));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), body);
  }
  return dir;
}

test("rewrites the root element and nothing else", () => {
  assert.equal(
    setSpanishLang(PAGE),
    '<!DOCTYPE html><html lang="es" data-theme="light"><body><p lang="en">x</p></body></html>',
  );
});

test("is idempotent", () => {
  const once = setSpanishLang(PAGE);
  assert.equal(setSpanishLang(once), once);
});

test("returns null for a document whose opening tag it does not recognise", () => {
  assert.equal(setSpanishLang('<html lang="fr"><body></body></html>'), null);
  assert.equal(setSpanishLang("<html><body></body></html>"), null);
});

test("touches es.html and everything under es/, and no English page", () => {
  const dir = exportDir({
    "index.html": PAGE,
    "glossary.html": PAGE,
    "glossary/qubit.html": PAGE,
    "es.html": PAGE,
    "es/glossary.html": PAGE,
    "es/glossary/qubit.html": PAGE,
    "es/glossary/qubit.txt": "not html",
  });
  assert.equal(spanishPages(dir).length, 3);
  assert.equal(run(dir), 3);
  for (const name of ["es.html", "es/glossary.html", "es/glossary/qubit.html"]) {
    assert.match(readFileSync(join(dir, name), "utf8"), /<html lang="es"/);
  }
  for (const name of ["index.html", "glossary.html", "glossary/qubit.html"]) {
    assert.match(readFileSync(join(dir, name), "utf8"), /<html lang="en"/);
  }
  assert.equal(readFileSync(join(dir, "es/glossary/qubit.txt"), "utf8"), "not html");
});

test("fails when the export holds no Spanish pages", () => {
  assert.throws(() => run(exportDir({ "index.html": PAGE })), /no Spanish pages/);
});

test("fails on a Spanish page it cannot mark", () => {
  const dir = exportDir({ "es.html": "<html><body></body></html>" });
  assert.throws(() => run(dir), /does not start with/);
});
