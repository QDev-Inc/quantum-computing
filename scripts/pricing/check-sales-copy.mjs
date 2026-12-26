#!/usr/bin/env node
// After `next build`: refuse to publish a store that says its credits buy nothing.
//
// Credits buy one thing, questions to the AI tutor, and only when this build has a
// tutor that charges them: NEXT_PUBLIC_TUTOR_METERED=1, with the tutor's address and
// the sign-in settings (isTutorMetered in web/src/lib/live-features.ts). Without
// those, /pricing says in several places that nothing spends credits, and its copy
// for agents says nothing is on sale. NEXT_PUBLIC_SALES_OPEN=1 then sells something
// that buys nothing. Both are settings, not commits, so no test of the repository
// can see them; this runs in the build that carries them and fails it. The site then
// stays on its last good build.
//
// It checks twice: the settings, by name, because without any one of them the site
// built here has no store or no tutor; and the sentences on the built pages. The
// note for agents ("Not on sale.") is chosen by the build itself, in
// web/src/lib/agent/pages.json. check-sales-copy.test.mjs fails while a phrase here
// matches no source text, so the list cannot go stale.
//
// With the store closed it does nothing.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SIGN_IN_SETTINGS } from "../lib/site-switches.mjs";

/** Sentences that are only true while nothing spends credits. No apostrophes: HTML escapes them. */
export const CLOSED_STORE_PHRASES = [
  "None of it is metered yet",
  "nothing debits them yet",
  "none of the three is metered yet",
  "a balance you buy today buys nothing today",
  "Nothing yet — that is the honest answer",
  "nothing draws them down yet",
  "Not selectable yet",
  "once tutor metering ships",
  "Not on sale.",
  "Nada de eso se mide todavía",
  "todavía nada los descuenta",
  "todavía no se mide ninguna de las tres",
  "un saldo que compres hoy no compra nada hoy",
  "Nada todavía — esa es la respuesta honesta",
  "Todavía no se puede elegir",
  "cuando se lance la medición del tutor",
  "No está a la venta.",
];

/** Sentences for a site whose tutor charges credits while plans are still not sold. */
export const NOT_ON_SALE_YET_PHRASES = [
  "plans and top-ups are not on sale yet",
  "Plans and top-ups are not on sale yet",
  "Plans and top-ups cannot be bought on this site yet",
  "los planes y las recargas todavía no están a la venta",
  "Los planes y las recargas todavía no están a la venta",
  "Los planes y las recargas todavía no se pueden comprar en este sitio",
];

/** The published copies of the pricing page: for readers and for agents, in each language. */
export const PRICING_FILES = ["pricing.html", "pricing/index.md", "es/pricing.html", "es/pricing/index.md"];

/** Everything in this build that contradicts an open store. Empty while it is closed. */
export function contradictions(outDir, env) {
  if (env.NEXT_PUBLIC_SALES_OPEN !== "1") return [];
  const unset = (names) => names.filter((name) => !env[name]);
  return [
    ...unset(["NEXT_PUBLIC_BILLING_URL"]).map((name) => `${name} is not set, so the store stays closed`),
    ...unset(SIGN_IN_SETTINGS).map((name) => `${name} is not set, so nobody can sign in, buy or ask`),
    ...unset(["NEXT_PUBLIC_TUTOR_URL"]).map((name) => `${name} is not set, so nothing on this site spends credits`),
    ...(env.NEXT_PUBLIC_TUTOR_METERED === "1"
      ? []
      : ["NEXT_PUBLIC_TUTOR_METERED is not 1, so nothing on this site spends credits"]),
    ...pagesThatDisagree(outDir),
  ];
}

function pagesThatDisagree(outDir) {
  return PRICING_FILES.flatMap((file) => {
    const path = join(outDir, file);
    if (!existsSync(path)) return [`${file}: missing from the build`];
    const text = readFileSync(path, "utf8");
    return [...CLOSED_STORE_PHRASES, ...NOT_ON_SALE_YET_PHRASES].filter((phrase) => text.includes(phrase)).map((phrase) => `${file}: "${phrase}"`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "out");
  const found = contradictions(outDir, process.env);
  if (found.length > 0) {
    console.error("check-sales-copy: NEXT_PUBLIC_SALES_OPEN is 1, but this build is not a working store:");
    for (const line of found) console.error(`  ${line}`);
    console.error("Finish the settings (lambda/stripe/README.md, then lambda/tutor/README.md), or remove this one. See scripts/pricing/check-sales-copy.mjs.");
    process.exit(1);
  }
}
