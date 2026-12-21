/**
 * The agent layer's words stay on the server. agent-en/es and
 * agents-page-en/es are read through lib/agent/agent-dict.ts; the shipped
 * dictionaries keep only the placeholder strings the client renders. A
 * client module that reached them, directly or through another module,
 * would put them back into the bundle every page loads.
 */
import fs from "node:fs";
import path from "node:path";
import { AGENT_DICTS, agentT } from "@/lib/agent/agent-dict";
import { en } from "@/i18n/locales/en";
import { es } from "@/i18n/locales/es";

const SRC = path.join(__dirname, "..", "..", "src");

function keys(v: unknown, at = ""): string[] {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return Object.entries(v).flatMap(([k, x]) => keys(x, at ? `${at}.${k}` : k));
  }
  return [at];
}

it("has the same keys in English and Spanish", () => {
  expect(keys(AGENT_DICTS.es).sort()).toEqual(keys(AGENT_DICTS.en).sort());
});

it("leaves only the placeholder's strings in the shipped dictionaries", () => {
  for (const dict of [en, es] as Array<Record<string, unknown>>) {
    expect(Object.keys(dict.agent as object)).toEqual(["placeholder"]);
    expect(dict.agentsPage).toBeUndefined();
  }
});

it("translates an agent key and falls back to a shipped one", () => {
  expect(agentT("es", "agent.pageLanguage")).toMatch(/Español/);
  expect(agentT("en", "agent.placeholder.load")).toBe("Load activity");
  expect(agentT("es", "agent.placeholder.load")).toBe("Cargar actividad");
});

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? files(path.join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [path.join(dir, d.name)] : [],
  );
}

function resolve(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

/** Value imports only: `import type` and `export type` vanish at compile time. */
function valueImports(file: string): string[] {
  const src = fs.readFileSync(file, "utf8");
  const out: string[] = [];
  for (const m of src.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^"'`;]*?\sfrom\s+)?["']([^"']+)["']/gm)) out.push(m[1]);
  for (const m of src.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  return out;
}

const isClient = (file: string) => /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(fs.readFileSync(file, "utf8"));
const SERVER_ONLY = /lib\/agent\/agent-dict\.ts$|i18n\/locales\/agents?-(?:page-)?(?:en|es)\.ts$/;

it("is reached by no client module, directly or through another module", () => {
  const clients = files(SRC).filter(isClient);
  expect(clients.length).toBeGreaterThan(50);
  const reached: string[] = [];
  for (const start of clients) {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length) {
      const f = stack.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      if (SERVER_ONLY.test(f)) {
        reached.push(`${path.relative(SRC, start)} -> ${path.relative(SRC, f)}`);
        continue;
      }
      for (const spec of valueImports(f)) {
        const r = resolve(f, spec);
        if (r) stack.push(r);
      }
    }
  }
  expect(reached).toEqual([]);
});
