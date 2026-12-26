/**
 * The end-of-module questions (src/lib/feedback/questions.ts) and the copy the
 * endpoint checks answers against (lambda/feedback/questions.json).
 *
 * It is also the generator: `npm run gen:feedback` runs it with
 * UPDATE_FEEDBACK=1, which writes the JSON from the TypeScript first.
 */
import { readFileSync, writeFileSync } from "fs";
import path from "path";
import { feedbackFor, MODULE_FEEDBACK } from "@/lib/feedback/questions";
import { MAX_COMMENT_CHARS } from "@/lib/feedback/client";
import { getSections } from "@/lib/sections";

const LAMBDA = path.join(__dirname, "../../../lambda/feedback");
const COPY = path.join(LAMBDA, "questions.json");

/** English only: the copy names what the weekly summary prints, and that is for us. */
const copy = Object.fromEntries(
  getSections().map((s) => [
    s.slug,
    {
      title: s.title,
      questions: MODULE_FEEDBACK[s.slug as keyof typeof MODULE_FEEDBACK].map((q) => ({
        id: q.id,
        text: q.text.en,
        improves: q.improves,
        options: q.options.map((o) => ({ id: o.id, text: o.text.en })),
      })),
    },
  ]),
);

if (process.env.UPDATE_FEEDBACK) writeFileSync(COPY, `${JSON.stringify(copy, null, 2)}\n`);

const all = Object.values(MODULE_FEEDBACK).flat();

describe("module feedback questions", () => {
  it("covers every module in the curriculum and nothing else", () => {
    expect(Object.keys(MODULE_FEEDBACK).sort()).toEqual(getSections().map((s) => s.slug).sort());
  });

  it("asks 2 or 3 questions a module, with 3 to 6 options each", () => {
    for (const questions of Object.values(MODULE_FEEDBACK)) {
      expect(questions.length).toBeGreaterThanOrEqual(2);
      expect(questions.length).toBeLessThanOrEqual(3);
      for (const q of questions) {
        expect(q.options.length).toBeGreaterThanOrEqual(3);
        expect(q.options.length).toBeLessThanOrEqual(6);
      }
    }
  });

  it("gives each question its own id across the course, and each option its own id in the question", () => {
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
    for (const q of all) {
      expect(q.id).toMatch(/^[a-z0-9-]+$/);
      const ids = q.options.map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("is written in both languages, and says what each answer would change", () => {
    for (const q of all) {
      for (const text of [q.text, ...q.options.map((o) => o.text)]) {
        expect(text.en.trim()).not.toBe("");
        expect(text.es.trim()).not.toBe("");
      }
      expect(q.improves.length).toBeGreaterThan(15);
    }
  });

  it("hands the form no `improves` line", () => {
    for (const slug of Object.keys(MODULE_FEEDBACK)) {
      expect(JSON.stringify(feedbackFor(slug))).not.toContain("improves");
    }
    expect(feedbackFor("99-nope")).toBeNull();
  });

  it("matches the endpoint's copy (npm run gen:feedback)", () => {
    expect(JSON.parse(readFileSync(COPY, "utf8"))).toEqual(copy);
  });

  it("stops a comment at the length the endpoint takes", () => {
    const core = readFileSync(path.join(LAMBDA, "feedback-core.mjs"), "utf8");
    expect(core).toContain(`export const MAX_COMMENT_CHARS = ${MAX_COMMENT_CHARS};`);
  });
});
