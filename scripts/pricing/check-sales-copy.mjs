#!/usr/bin/env node
// After `next build`: refuse to publish a store that says its credits buy nothing.
//
// While nothing spends credits, /pricing says so in several places, and its copy
// for agents says nothing is on sale. That is true today. It stops being true on
// the day NEXT_PUBLIC_SALES_OPEN is set to 1, and that switch is a setting, not a
// commit, so no test of the repository can see it flip. This runs in the build
// that carries the setting. It fails when the store is open and one of these
// sentences is still on the page; the site then stays on its last good build.
//
// To open the store, first merge the copy that says what credits buy
// (web/src/i18n/locales/en.ts and es.ts), and take each phrase that is gone off
// the list below. The note for agents ("Not on sale.") is chosen by the build
// itself, in web/src/lib/agent/pages.json, and stays on the list.
// check-sales-copy.test.mjs fails while a phrase here matches no source text, so
// the list cannot go stale.
//
// With the store closed it does nothing.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Sentences that are only true while nothing spends credits. No apostrophes: HTML escapes them. */
export const CLOSED_STORE_PHRASES = [
  "None of it is metered yet",
  "nothing debits them yet",
  "none of the three is metered yet",
  "a balance you buy today buys nothing today",
  "Nothing yet — that is the honest answer",
  "nothing draws them down yet",
  "every question is answered free by Claude Haiku",
  "Not selectable yet",
  "once tutor metering ships",
  "Not on sale.",
  "Nada de eso se mide todavía",
  "todavía nada los descuenta",
  "todavía no se mide ninguna de las tres",
  "un saldo que compres hoy no compra nada hoy",
  "Nada todavía — esa es la respuesta honesta",
  "cada pregunta la responde gratis Claude Haiku",
  "Todavía no se puede elegir",
  "cuando se lance la medición del tutor",
  "No está a la venta.",
];

/** The published copies of the pricing page: for readers and for agents, in each language. */
export const PRICING_FILES = ["pricing.html", "pricing/index.md", "es/pricing.html", "es/pricing/index.md"];

/** Every "file: phrase" that contradicts an open store. Empty while it is closed. */
export function contradictions(outDir, salesOpen) {
  if (salesOpen !== "1") return [];
  return PRICING_FILES.flatMap((file) => {
    const path = join(outDir, file);
    if (!existsSync(path)) return [`${file}: missing from the build`];
    const text = readFileSync(path, "utf8");
    return CLOSED_STORE_PHRASES.filter((phrase) => text.includes(phrase)).map((phrase) => `${file}: "${phrase}"`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "out");
  const found = contradictions(outDir, process.env.NEXT_PUBLIC_SALES_OPEN);
  if (found.length > 0) {
    console.error("check-sales-copy: NEXT_PUBLIC_SALES_OPEN is 1, and the pricing page still says credits buy nothing:");
    for (const line of found) console.error(`  ${line}`);
    console.error("Merge the new copy first, or remove the setting. See scripts/pricing/check-sales-copy.mjs.");
    process.exit(1);
  }
}
