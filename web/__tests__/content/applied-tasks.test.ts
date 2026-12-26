/**
 * The applied tasks in the lessons: one "Put it to work" chapter per lesson at
 * most, in both languages, with one task card. The rest of the lessons can
 * gain theirs one at a time: nothing here counts how many there are.
 */
import { curriculum, curriculumAnswers, outlineChapters } from "@/lib/agent/curriculum";
import { lessonMarkdown } from "@/lib/agent/lesson-markdown";
import { fenceText } from "@/lib/agent/fence-text";
import { guideFences } from "@/lib/agent/guide-fences";
import { isAppliedTask, parseQuiz, type AppliedTaskQuestion } from "@/lib/quiz-schema";
import { exampleBlocks } from "@/components/quantum/example-blocks";
import { getManifestSection } from "@/lib/manifest";
import { GUIDES, type Guide } from "../_support/guides";

const HEADING = { en: "## Put it to work", es: "## Ponlo en práctica" } as const;

/** A guide's `##` chapters, split outside code fences. */
function chapter(guide: Guide): string[] {
  const lines = guide.text.split("\n");
  const fences = guideFences(guide.text);
  const heads = lines.flatMap((l, i) => (/^## /.test(l) && !fences.some((f) => i > f.start && i < f.end) ? [i] : []));
  return heads.map((from, k) => lines.slice(from, heads[k + 1] ?? lines.length).join("\n"));
}
const tasksIn = (text: string): AppliedTaskQuestion[] =>
  guideFences(text)
    .filter((f) => f.lang === "quiz")
    .flatMap((f) => parseQuiz(f.body).questions.filter(isAppliedTask));

const pairs = GUIDES.filter((g) => g.locale === "en").map((en) => ({
  en,
  es: GUIDES.find((g) => g.slug === en.slug && g.locale === "es")!,
}));
const withTask = pairs.filter((p) => tasksIn(p.en.text).length > 0);

it("finds the tasks", () => {
  expect(withTask.map((p) => p.en.slug)).toEqual(
    expect.arrayContaining(["01-foundations", "02-hardware", "06-hybrid-jobs"]),
  );
});

describe.each(pairs.map((p) => [p.en.slug, p] as const))("%s", (_slug, { en, es }) => {
  it("has at most one task, in its own chapter, in both languages", () => {
    for (const g of [en, es]) {
      const all = tasksIn(g.text);
      expect(all.length).toBeLessThanOrEqual(1);
      const own = chapter(g).filter((c) => c.startsWith(`${HEADING[g.locale]}\n`));
      expect(own).toHaveLength(all.length);
      if (all.length) expect(tasksIn(own[0])).toHaveLength(1);
    }
    expect(tasksIn(es.text).map((q) => [q.id, q.rubric.length, q.minutes])).toEqual(
      tasksIn(en.text).map((q) => [q.id, q.rubric.length, q.minutes]),
    );
  });
});

describe.each(withTask.map((p) => [p.en.slug, p] as const))("%s: the task", (slug, { en, es }) => {
  const [q] = tasksIn(en.text);
  const [qEs] = tasksIn(es.text);

  it("has a permanent id, a hint for a learner who is stuck, and is translated", () => {
    expect(q.id).toMatch(/^apply-[a-z]+-1$/);
    expect(q.hint?.trim()).toBeTruthy();
    expect(qEs.hint?.trim()).toBeTruthy();
    for (const field of ["q", "a", "example", "hint"] as const) expect(qEs[field]).not.toBe(q[field]);
    expect(qEs.rubric.filter((line) => q.rubric.includes(line))).toEqual([]);
  });

  it("gives its own time, for the chapter's heading to show", () => {
    expect(q.minutes).toBeGreaterThanOrEqual(30);
  });

  it("points to a notebook of its own lesson that runs in the browser", () => {
    for (const g of [en, es]) {
      const own = chapter(g).find((c) => c.startsWith(HEADING[g.locale]))!;
      const [, file] = /`notebooks\/([^`]+\.ipynb)`/.exec(own)!;
      expect(getManifestSection(slug)!.notebooks.find((n) => n.filename === file)?.runnable).toBe(true);
    }
  });

  it("states no result in the list: no figure that only the worked example gives", () => {
    for (const [task, g] of [[q, en], [qEs, es]] as const) {
      const brief = chapter(g).find((c) => c.startsWith(HEADING[g.locale]))!.split("```quiz")[0];
      const figures = (s: string) => s.match(/\d[\d,.]*\d|\d/g) ?? [];
      const known = new Set(figures(brief));
      const told = [...task.rubric, task.q, task.hint!].flatMap(figures);
      // 1,000 shots is a floor the list asks for, and 8 settings are the brief's.
      expect(told.filter((n) => !known.has(n))).toEqual([]);
    }
  });

  it("has a worked example whose shape matches in both languages", () => {
    const shape = (s: string) => exampleBlocks(s).map((b) => (b.type === "table" ? `table ${b.rows.length}` : b.type));
    expect(shape(q.example).length).toBeGreaterThan(5);
    expect(shape(qEs.example)).toEqual(shape(q.example));
    const code = (s: string) => exampleBlocks(s).flatMap((b) => (b.type === "code" ? [b.text] : []));
    expect(code(qEs.example)).toEqual(code(q.example));
  });

  it("is in the agent layer as a question, a list and a pointer to its brief", async () => {
    for (const [task, g] of [[q, en], [qEs, es]] as const) {
      const c = await curriculum(g.locale, outlineChapters);
      const section = c.sections.find((s) => s.slug === slug)!;
      const check = (section.checks as Array<Record<string, unknown>>).find((x) => x.id === `quiz:${task.id}`)!;
      expect(check).toMatchObject({ prompt: task.q, rubric: task.rubric, hints: [task.hint] });
      expect((check.facts as string[])[0]).toMatch(g.locale === "es" ? /encargo/ : /brief/);
      expect((check.grading as { params: { rule: string } }).params.rule).toMatch(g.locale === "es" ? /lista/ : /rubric/);
      const answers = await curriculumAnswers(g.locale);
      expect(answers.answers[`quiz:${task.id}`]).toEqual({ kind: "quiz", reference: task.a, example: task.example });
    }
  });

  it("keeps the conclusion and the worked example out of every question layer", async () => {
    for (const [task, g] of [[q, en], [qEs, es]] as const) {
      const json = JSON.stringify(await curriculum(g.locale, outlineChapters));
      const md = (await lessonMarkdown(slug, g.locale))!;
      const fence = guideFences(g.text).find((f) => f.lang === "quiz" && f.body.includes(task.id))!;
      const placeholder = JSON.stringify(fenceText("quiz", fence.body, g.locale));
      const prose = exampleBlocks(task.example).flatMap((b) => (b.type === "p" ? [b.text] : []));
      for (const secret of [task.a, ...prose]) {
        const quoted = JSON.stringify(secret).slice(1, -1);
        expect([json.includes(quoted), placeholder.includes(quoted), md.includes(secret)]).toEqual([false, false, false]);
      }
      for (const line of task.rubric) expect(md).toContain(line);
    }
  });
});
