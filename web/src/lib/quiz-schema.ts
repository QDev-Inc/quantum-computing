// Parse + validate the JSON inside a ```quiz fenced block.
//
// A quiz is a list of MARKED questions. Each one carries a `check` (see
// answer-check.ts), the learner commits an answer, and the site marks it: there
// is no "reveal and rate yourself". Each question becomes an FSRS card under
// `qc:card:quiz:<id>`, graded by the mark, and returns on /review as the same
// question.
//
//   { "questions": [ { "id", "q", "hint"?, "check": {...}, "a", "review" } ],
//     "placement"?: { "pass": 7, "next": "01-foundations" },
//     "task"?: { "minutes": 50, "example": "one full reply, in light markdown" } }
//
// A quiz with `task` is an applied task: the questions are the decisions and
// figures of the job described above it. `minutes` is the time the whole job
// takes. `example` is shown once every question has an answer; its grammar is
// in components/quantum/example-blocks.ts.
//
// `a` is the explanation shown after the commit, right or wrong. `review` names
// the chapter that teaches it, as "<lesson>#<heading>", in the guide's own
// language, so a missed question can point somewhere.
//
// It degrades to an error card on any mistake, and the GUIDE-corpus tests run
// this parser over every fence, so a mistake fails CI first.
//
// IMPORTANT: never rename or reuse a question `id` — it is the localStorage
// key (via quizCardId), so a changed id silently orphans a learner's progress.

import { parseCheck, type AnswerCheck } from "./answer-check";

export interface QuizQuestion {
  /**
   * Stable author id. Scoped under the `quiz:` card-key prefix so it cannot
   * collide with a bare ```qcard id or a graded-Rep `kind:id` key.
   */
  id: string;
  q: string;
  /** Optional — see README's fence contract. The component branches on absence. */
  hint?: string;
  check: AnswerCheck;
  /** The explanation, shown after the commit. */
  a: string;
  /** The chapter that teaches this: "01-foundations#the-born-rule". */
  review: string;
}

/** A quiz that says where to start: at least `pass` right sends the learner to `next`. */
export interface Placement {
  pass: number;
  next: string;
}

/** What makes a quiz an applied task: the job's own time, and one full reply to compare with. */
export interface AppliedTask {
  minutes: number;
  example: string;
}

export interface ParsedQuiz {
  questions: QuizQuestion[];
  placement?: Placement;
  task?: AppliedTask;
  error?: string;
}

/** "<lesson>#<heading>", the form `review` takes. */
export const REVIEW_REF = /^\d\d-[a-z-]+#[^\s#]+$/;

/**
 * Review-card storage id for a quiz question: `quiz:<id>`. Mirrors
 * `cardIdFor(kind, id)` for graded Reps, but quiz is not a live-widget CardKind
 * of its own (it is a "recall" card whose key carries this prefix), so the
 * prefix lives here rather than on that union.
 */
export function quizCardId(questionId: string): string {
  return `quiz:${questionId}`;
}

export function parseQuiz(source: string): ParsedQuiz {
  try {
    let data: { questions?: unknown; placement?: unknown; task?: unknown };
    try {
      data = JSON.parse(source) as typeof data;
    } catch {
      // The curated phrasing parse-utils' parseJsonObject returns, rather than
      // the raw V8 SyntaxError ("Expected property name or '}' in JSON at
      // position 2") this used to forward verbatim into the learner-facing
      // error card. Not imported from parse-utils because that module pulls in
      // the math kernel, which would put it back into the quiz's own chunk —
      // the exact weight the ./error-card lean-import path removes.
      throw new Error("invalid JSON");
    }
    if (!data || !Array.isArray(data.questions)) {
      throw new Error('expected a { "questions": [ ... ] } object');
    }
    if (data.questions.length === 0) {
      throw new Error("quiz needs at least one question");
    }
    const seen = new Set<string>();
    const questions = data.questions.map((item, i): QuizQuestion => {
      // Guard the entry itself first: a `null` array element would otherwise
      // make the field reads below throw a raw TypeError, which the catch would
      // forward to the learner in place of the friendly message.
      if (item === null || typeof item !== "object" || Array.isArray(item)) {
        throw new Error(`question ${i + 1} must be an object`);
      }
      const q = item as Partial<QuizQuestion>;
      if (typeof q.id !== "string" || !q.id.trim()) {
        throw new Error(`question ${i + 1} needs a non-empty string "id"`);
      }
      if (seen.has(q.id)) {
        throw new Error(`duplicate question id "${q.id}"`);
      }
      seen.add(q.id);
      if (typeof q.q !== "string" || !q.q.trim() || typeof q.a !== "string" || !q.a.trim()) {
        throw new Error(`question ${i + 1} needs string "q" and "a" fields`);
      }
      // Guard the optional hint so a malformed (non-string truthy) value surfaces
      // as the friendly parse-error card instead of crashing renderInline.
      if (q.hint != null && typeof q.hint !== "string") {
        throw new Error(`question ${i + 1} "hint" must be a string`);
      }
      if (typeof q.review !== "string" || !REVIEW_REF.test(q.review)) {
        throw new Error(`question ${i + 1} needs "review": "<lesson>#<heading>"`);
      }
      return {
        id: q.id,
        q: q.q,
        ...(q.hint ? { hint: q.hint } : {}),
        check: parseCheck(q.check, `question ${i + 1}`),
        a: q.a,
        review: q.review,
      };
    });
    let placement: Placement | undefined;
    if (data.placement !== undefined) {
      const p = data.placement as Partial<Placement> | null;
      if (
        !p ||
        !Number.isInteger(p.pass) ||
        p.pass! < 1 ||
        p.pass! > questions.length ||
        typeof p.next !== "string" ||
        !/^\d\d-[a-z-]+$/.test(p.next)
      ) {
        throw new Error('"placement" needs a "pass" mark within the quiz and a "next" lesson');
      }
      placement = { pass: p.pass!, next: p.next };
    }
    let task: AppliedTask | undefined;
    if (data.task !== undefined) {
      const given = data.task as Partial<AppliedTask> | null;
      if (
        !given ||
        !Number.isInteger(given.minutes) ||
        given.minutes! < 1 ||
        typeof given.example !== "string" ||
        !given.example.trim()
      ) {
        throw new Error('"task" needs whole "minutes" and an "example" text');
      }
      task = { minutes: given.minutes!, example: given.example };
    }
    return { questions, ...(placement ? { placement } : {}), ...(task ? { task } : {}) };
  } catch (e) {
    return { questions: [], error: (e as Error).message };
  }
}
