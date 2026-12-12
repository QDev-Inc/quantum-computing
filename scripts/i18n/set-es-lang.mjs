#!/usr/bin/env node
// After `next build`: mark the exported Spanish pages as Spanish.
//
// The site has one root layout, and a root layout cannot know which page it is
// wrapping, so every exported file starts `<html lang="en"`. The pages under
// /es are prerendered in Spanish (web/src/i18n/routes.ts), and a document that
// declares English around Spanish text is read aloud with the wrong voice by a
// screen reader until the script in the layout corrects it. This rewrites the
// attribute in the files themselves: web/out/es.html and web/out/es/**/*.html.
//
// It runs as web's `postbuild`, and it FAILS the build when it finds nothing to
// do or a file it does not recognise, so a change to the layout's opening tag
// or to where the Spanish pages are exported cannot pass unnoticed.

import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ENGLISH = '<html lang="en"';
const SPANISH = '<html lang="es"';

/**
 * The document with its root element declared Spanish. Returns null when the
 * opening tag is not the one the layout writes.
 */
export function setSpanishLang(html) {
  if (html.includes(SPANISH)) return html;
  if (!html.includes(ENGLISH)) return null;
  return html.replace(ENGLISH, SPANISH);
}

/** Every .html file at or under `dir`. */
function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith(".html") ? [path] : [];
  });
}

/** The exported Spanish pages under an export directory. */
export function spanishPages(outDir) {
  const root = join(outDir, "es.html");
  const tree = join(outDir, "es");
  return [
    ...(existsSync(root) ? [root] : []),
    ...(existsSync(tree) ? htmlFiles(tree) : []),
  ];
}

/** Rewrite every Spanish page in place; returns how many files there were. */
export function run(outDir) {
  const files = spanishPages(outDir);
  if (files.length === 0) {
    throw new Error(`no Spanish pages found under ${outDir} (expected es.html and es/)`);
  }
  for (const file of files) {
    const next = setSpanishLang(readFileSync(file, "utf8"));
    if (next === null) {
      throw new Error(`${file} does not start with ${ENGLISH}; update scripts/i18n/set-es-lang.mjs`);
    }
    writeFileSync(file, next);
  }
  return files.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "out");
  try {
    const count = run(outDir);
    console.log(`set-es-lang: ${count} Spanish pages marked lang="es"`);
  } catch (err) {
    console.error(`set-es-lang: ${err.message}`);
    process.exit(1);
  }
}
