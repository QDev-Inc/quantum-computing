// R5 in docs/agent-access.md: every widget kind has an agent path.
//
// A new fence token added to WIDGET_LANGS fails here, by name, until it has
// a text form in fence-text.ts, a title and a summary in both languages, and
// (for a check) a grading method, a kind name and a reference answer.
import fs from "fs";
import path from "path";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import { TITLE_KEY, fenceText } from "@/lib/agent/fence-text";
import { KIND_NAME, METHOD_BY_KIND, GRADING_METHODS } from "@/lib/agent/curriculum";
import { isCheckFence } from "@/lib/lesson-checks";
import { agentEn } from "@/i18n/locales/agent-en";
import { agentEs } from "@/i18n/locales/agent-es";
import { en } from "@/i18n/locales/en";
import { es } from "@/i18n/locales/es";

const KINDS = [...WIDGET_LANGS].sort();
const FENCE_TEXT_SRC = fs.readFileSync(path.join(__dirname, "../../src/lib/agent/fence-text.ts"), "utf8");
const CURRICULUM_SRC = fs.readFileSync(path.join(__dirname, "../../src/lib/agent/curriculum.ts"), "utf8");
const ANSWERS_SRC = CURRICULUM_SRC.slice(CURRICULUM_SRC.indexOf("export function answersFor"));

function lookup(dict: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), dict);
}

const summaryOf = (dict: unknown, kind: string) => lookup(dict, `widget.${kind}.summary`);

it("covers every kind the renderer routes to a widget", () => {
  expect(KINDS.length).toBeGreaterThan(30);
});

describe.each(KINDS)("%s", (kind) => {
  it("has its own case in fenceText, with no default branch to fall into", () => {
    expect(FENCE_TEXT_SRC).toContain(`case "${kind}"`);
    expect(FENCE_TEXT_SRC).not.toMatch(/^\s*default\s*:/m);
  });

  it("has a title in both languages", () => {
    const key = TITLE_KEY[kind];
    expect(key).toBeDefined();
    if (key.startsWith("agent.")) {
      expect(lookup(agentEn, key.slice("agent.".length))).toEqual(expect.any(String));
      expect(lookup(agentEs, key.slice("agent.".length))).toEqual(expect.any(String));
    } else {
      expect(lookup(en, key)).toEqual(expect.any(String));
      expect(lookup(es, key)).toEqual(expect.any(String));
    }
  });

  it("has a summary in both languages", () => {
    expect(summaryOf(agentEn, kind)).toEqual(expect.any(String));
    expect(summaryOf(agentEs, kind)).toEqual(expect.any(String));
  });

  it("reads as text even from an unreadable fence", () => {
    const ft = fenceText(kind, "{ not valid", "en");
    expect(ft.kind).toBe(kind);
    expect(ft.title).not.toBe(kind);
    expect(ft.summary).not.toMatch(/^agent\./);
  });

  if (isCheckFence(kind)) {
    it("is a check with a grading method, a kind name and a reference answer", () => {
      const method = METHOD_BY_KIND[kind];
      expect(method).toBeDefined();
      if (typeof method === "string") expect(GRADING_METHODS).toContain(method);
      expect(KIND_NAME[kind]).toEqual(expect.any(String));
      expect(ANSWERS_SRC).toContain(`case "${kind}"`);
    });
  }
});
