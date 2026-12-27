/**
 * The applied tasks in the lessons: one "Put it to work" chapter per lesson at
 * most, in both languages, with one marked quiz that carries a `task`. The rest of the lessons can
 * gain theirs one at a time: nothing here counts how many there are.
 */
import { curriculum, curriculumAnswers, outlineChapters } from "@/lib/agent/curriculum";
import { lessonMarkdown } from "@/lib/agent/lesson-markdown";
import { fenceText } from "@/lib/agent/fence-text";
import { guideFences } from "@/lib/agent/guide-fences";
import { parseQuiz, quizCardId, type AppliedTask, type QuizQuestion } from "@/lib/quiz-schema";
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
interface Task {
  questions: QuizQuestion[];
  task: AppliedTask;
}
const tasksIn = (text: string): Task[] =>
  guideFences(text)
    .filter((f) => f.lang === "quiz")
    .flatMap((f) => {
      const { questions, task } = parseQuiz(f.body);
      return task ? [{ questions, task }] : [];
    });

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
    expect(tasksIn(es.text).map((t) => t.task.minutes)).toEqual(tasksIn(en.text).map((t) => t.task.minutes));
  });
});

describe.each(withTask.map((p) => [p.en.slug, p] as const))("%s: the task", (slug, { en, es }) => {
  const [t] = tasksIn(en.text);
  const [tEs] = tasksIn(es.text);
  const both = [[t, en], [tEs, es]] as const;

  it("asks several questions, each with its own id and a hint, and is translated", () => {
    expect(t.questions.length).toBeGreaterThanOrEqual(5);
    t.questions.forEach((q, i) => {
      expect(q.id).toMatch(/^apply-[a-z]+-[a-z-]+$/);
      for (const field of ["q", "a", "hint"] as const) {
        expect(q[field]?.trim()).toBeTruthy();
        expect(tEs.questions[i][field]).not.toBe(q[field]);
      }
    });
    expect(tEs.task.example).not.toBe(t.task.example);
  });

  it("never states one question's number in another question", () => {
    for (const [{ questions }] of both) {
      for (const q of questions) {
        if (q.check.type !== "number") continue;
        const others = questions.filter((o) => o !== q).map((o) =>
          [o.q, o.hint, ...(o.check.type === "number" ? [] : o.check.options.map((x) => x.text))].join(" "),
        );
        const figures = others.flatMap((s) => s.match(/\d[\d,.]*\d/g) ?? []).map((n) => Number(n.replace(/,/g, "")));
        for (const f of q.check.fields) {
          if (Math.abs(f.answer) >= 10 || !Number.isInteger(f.answer)) expect([q.id, figures.includes(f.answer)]).toEqual([q.id, false]);
        }
      }
    }
  });

  it("gives its own time, for the chapter's heading to show", () => {
    expect(t.task.minutes).toBeGreaterThanOrEqual(30);
  });

  it("points to a notebook of its own lesson that runs in the browser", () => {
    for (const g of [en, es]) {
      const own = chapter(g).find((c) => c.startsWith(HEADING[g.locale]))!;
      const [, file] = /`notebooks\/([^`]+\.ipynb)`/.exec(own)!;
      expect(getManifestSection(slug)!.notebooks.find((n) => n.filename === file)?.runnable).toBe(true);
    }
  });

  it("asks for nothing the site cannot mark", () => {
    for (const g of [en, es]) {
      const own = chapter(g).find((c) => c.startsWith(HEADING[g.locale]))!;
      expect(own).not.toMatch(/write your (reply|answer|recommendation)|escribe tu (respuesta|recomendación)/i);
    }
  });

  it("has a full reply whose shape matches in both languages", () => {
    const shape = (s: string) => exampleBlocks(s).map((b) => (b.type === "table" ? `table ${b.rows.length}` : b.type));
    expect(shape(t.task.example).length).toBeGreaterThan(5);
    expect(shape(tEs.task.example)).toEqual(shape(t.task.example));
    const code = (s: string) => exampleBlocks(s).flatMap((b) => (b.type === "code" ? [b.text] : []));
    expect(code(tEs.task.example)).toEqual(code(t.task.example));
  });

  it("is in the agent layer as marked questions, with the full reply on the last answer alone", async () => {
    for (const [{ questions, task }, g] of both) {
      const c = await curriculum(g.locale, outlineChapters);
      const checks = c.sections.find((s) => s.slug === slug)!.checks as Array<Record<string, unknown>>;
      const { answers } = await curriculumAnswers(g.locale);
      questions.forEach((q, i) => {
        const id = quizCardId(q.id);
        expect(checks.find((x) => x.id === id)).toMatchObject({ prompt: q.q, hints: [q.hint] });
        expect((checks.find((x) => x.id === id)!.facts as string[])[0]).toContain(String(task.minutes));
        expect(answers[id]).toMatchObject({ kind: "quiz", explanation: q.a });
        expect(answers[id].example).toBe(i === questions.length - 1 ? task.example : undefined);
      });
    }
  });

  it("keeps the explanations and the full reply out of every question layer", async () => {
    for (const [{ questions, task }, g] of both) {
      const json = JSON.stringify(await curriculum(g.locale, outlineChapters));
      const md = (await lessonMarkdown(slug, g.locale))!;
      const fence = guideFences(g.text).find((f) => f.lang === "quiz" && f.body.includes(questions[0].id))!;
      const text = fenceText("quiz", fence.body, g.locale);
      expect(text.facts?.[0]).toContain(String(task.minutes));
      const prose = exampleBlocks(task.example).flatMap((b) => (b.type === "p" ? [b.text] : []));
      for (const secret of [...questions.map((q) => q.a), ...prose]) {
        const quoted = JSON.stringify(secret).slice(1, -1);
        expect([json.includes(quoted), JSON.stringify(text).includes(quoted), md.includes(secret)]).toEqual([false, false, false]);
      }
      for (const q of questions) expect(md).toContain(q.q);
    }
  });
});
