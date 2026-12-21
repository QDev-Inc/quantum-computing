/**
 * Rules R2 and R3 (docs/agent-access.md) over the files the postbuild writes:
 * site.json and every page copy (out/**\/index.md). llms-txt.test.ts and
 * agents-page.test.tsx hold the hand-written agent files to the same rules;
 * this holds what is converted from the site's own pages, which is where a
 * page written for people can say something an agent would take as an offer.
 *
 * Needs a build. Skipped when out/site.json is absent, unless
 * AGENT_REQUIRE_OUT is set (CI sets it after `npm run build`).
 *
 * What is held to which rule, and why:
 *   - every document: R3 (no model, account number, unpublished address,
 *     retired domain, pricing internals), with two named exceptions below;
 *   - site pages and browser tools: R2 (nothing that is off is offered);
 *   - lessons and glossary terms: R3 only. They are course prose about
 *     quantum computing and Amazon Braket, where "sign in", "priority" and
 *     "runs on hardware" are physics and AWS facts, not offers of this site;
 *   - a page with a reader's note (pages.json `note`) is exempt from R2,
 *     because its note is what makes it true to read: the price list says
 *     nothing is on sale, the history says it is a history, the privacy
 *     policy says which of its sections describe something that is off.
 */
import fs from "node:fs";
import path from "node:path";
import { claimHits, r3Hits } from "../_support/agent-copy";
import PAGES from "@/lib/agent/pages.json";

const OUT = path.join(__dirname, "..", "..", "out");
const SITE_JSON = path.join(OUT, "site.json");
const present = fs.existsSync(SITE_JSON);
if (!present && process.env.AGENT_REQUIRE_OUT) {
  throw new Error("AGENT_REQUIRE_OUT is set but out/site.json is missing: run `npm run build` first");
}

interface Doc {
  id: string;
  type: string;
  lang: string;
  url: string;
  markdownUrl: string | null;
  description: string;
  text: string;
}

type Entry = { path: string; es: boolean; note?: { en: string; es: string } };
const NOTED = new Map<string, string>();
for (const p of PAGES.pages as Entry[]) {
  if (!p.note) continue;
  NOTED.set(p.path, p.note.en);
  if (p.es) NOTED.set(`/es${p.path}`, p.note.es);
}

/** R3 hits a noted page is allowed, each for a reason a reader of it can see. */
const R3_ALLOWED: Record<string, RegExp> = {
  // The price list names the tutor's model family, as the page does.
  "/pricing": /names a model: "(?:Haiku|Sonnet|Opus)"/,
  "/es/pricing": /names a model: "(?:Haiku|Sonnet|Opus)"/,
  // The history records the move off the retired domain, on its date.
  "/changelog": /names a retired domain/,
  "/es/changelog": /names a retired domain/,
};

/**
 * True sentences that a ban-list pattern reads as an offer. Each is removed
 * before R2 is tried, never a whole page.
 */
const TRUE_PHRASES: Array<[RegExp, string]> = [
  [/priority QPU access|acceso prioritario a QPU/g, "Amazon Braket Hybrid Jobs' own priority access, which lesson 06 teaches"],
  [/que un dispositivo ejecuta en hardware/g, "the glossary's definition of a native gate set: what a device runs, not what this site runs"],
];

const pathOf = (url: string) => new URL(url).pathname.replace(/\/$/, "") || "/";

/** /agents lists what is off under its own heading; that list states, it does not offer. */
function withoutUnavailableList(text: string): string {
  return text.replace(/\n## (?:Not available on this site|No disponible en este sitio)\n[\s\S]*?(?=\n## |$)/, "\n");
}

function markdownFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return ["lab", "pyodide", "monaco", "_next"].includes(d.name) ? [] : markdownFiles(p);
    return d.name === "index.md" ? [p] : [];
  });
}

(present ? describe : describe.skip)("the built agent files", () => {
  const docs: Doc[] = present ? (JSON.parse(fs.readFileSync(SITE_JSON, "utf8")) as { documents: Doc[] }).documents : [];

  it("carries every page copy, word for word", () => {
    const byUrl = new Map(docs.filter((d) => d.markdownUrl).map((d) => [new URL(d.markdownUrl!).pathname, d]));
    const files = markdownFiles(OUT);
    expect(files.length).toBeGreaterThan(200);
    const missing: string[] = [];
    for (const f of files) {
      const rel = `/${path.relative(OUT, f).split(path.sep).join("/")}`;
      const doc = byUrl.get(rel);
      if (!doc) missing.push(rel);
      else expect([rel, fs.readFileSync(f, "utf8") === doc.text]).toEqual([rel, true]);
    }
    expect(missing).toEqual([]);
  });

  it("puts each reader's note under its page's canonical line", () => {
    for (const [p, note] of NOTED) {
      const doc = docs.find((d) => pathOf(d.url) === p);
      expect([p, doc ? "found" : "missing"]).toEqual([p, "found"]);
      expect([p, doc!.text.includes(`\nCanonical: ${doc!.url}\n\n${note}\n`)]).toEqual([p, true]);
    }
  });

  it("names no model, account number, unpublished address, retired domain or pricing internal (R3)", () => {
    const hits = docs.flatMap((d) => {
      const allowed = R3_ALLOWED[pathOf(d.url)];
      return [...r3Hits(d.text, d.id), ...r3Hits(d.description, `${d.id}:description`)].filter((h) => !allowed?.test(h));
    });
    expect(hits).toEqual([]);
  });

  it("offers nothing that is off, on any site page or tool without a reader's note (R2)", () => {
    const held = docs.filter((d) => (d.type === "page" || d.type === "tool") && !NOTED.has(pathOf(d.url)));
    expect(held.length).toBeGreaterThan(10);
    const hits = held.flatMap((d) => {
      let text = withoutUnavailableList(`${d.description}\n\n${d.text}`);
      for (const [phrase] of TRUE_PHRASES) text = text.replace(phrase, "");
      return claimHits(text, d.id);
    });
    expect(hits).toEqual([]);
  });

  it("describes each document with prose, never a header label", () => {
    const labels = /^(?:Canonical|Language|Other language|Dirección canónica|Idioma|Otro idioma):/;
    expect(docs.filter((d) => labels.test(d.description)).map((d) => d.id)).toEqual([]);
  });
});

it("finds every noted page in pages.json", () => {
  expect([...NOTED.keys()].sort()).toEqual(["/changelog", "/es/changelog", "/es/pricing", "/es/privacy", "/pricing", "/privacy"]);
});
