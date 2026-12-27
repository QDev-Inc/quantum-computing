/**
 * A question the site marks, wherever it is asked: a quiz question or a recall
 * card, in a lesson or on /review. One shape for the component that asks it
 * (components/quantum/marked-question.tsx), the copy a review card keeps, and
 * the text an AI agent reads.
 *
 * Plain module: no React, no storage, no clock.
 */

import type { Locale } from "@/i18n/types";
import { parseCheck, type AnswerCheck } from "./answer-check";
import type { CardSpec } from "./card-schema";
import { lessonHref } from "./lesson-href";
import { quizCardId, type QuizQuestion } from "./quiz-schema";

export interface MarkedQuestion {
  /** Its review card: `quiz:<id>` for a quiz question, the bare id for a recall card. */
  cardId: string;
  prompt: string;
  hint?: string;
  check: AnswerCheck;
  /** Shown to everyone after the commit. */
  explanation: string;
}

const withHint = (hint: string | undefined) => (hint ? { hint } : {});

export function fromQuiz(q: QuizQuestion): MarkedQuestion {
  return { cardId: quizCardId(q.id), prompt: q.q, ...withHint(q.hint), check: q.check, explanation: q.a };
}

export function fromCard(spec: CardSpec): MarkedQuestion {
  return { cardId: spec.id, prompt: spec.prompt, ...withHint(spec.hint), check: spec.check, explanation: spec.answer };
}

/** The lesson page and heading a `review` reference names: "01-foundations#the-born-rule". */
export function reviewHref(ref: string): string {
  const [lesson, heading] = ref.split("#");
  return `/learn/${lesson}#${encodeURIComponent(heading)}`;
}

/** The right answer as text: the right option, or every one, or each number by its label. */
export function rightAnswers(check: AnswerCheck): string[] {
  return check.type === "number"
    ? check.fields.map((f) => `${f.label}: ${f.answer}`)
    : check.options.filter((o) => o.correct).map((o) => o.text);
}

/**
 * What a review card keeps so /review can ask the question again, as `source`.
 * The prompt and the explanation are already the card's `prompt` and `answer`,
 * so they are not written twice: a learner's whole snapshot has a size cap on
 * the sync server, and every card of the course is in it.
 */
export function recallSource(question: MarkedQuestion, lang: Locale): string {
  return JSON.stringify({ lang, ...withHint(question.hint), check: question.check });
}

export interface StoredQuestion {
  question: MarkedQuestion;
  lang: Locale;
}

/**
 * The question a stored review card holds, or null when it holds none this
 * site can mark (cached before questions were marked, or not valid). It is
 * read from storage and from synced copies, so it goes through the same parser
 * as an authored one.
 */
export function storedQuestion(
  cardId: string,
  content: { prompt?: unknown; answer?: unknown; kind?: unknown; source?: unknown } | null,
): StoredQuestion | null {
  if (!content || content.kind !== "recall" || typeof content.source !== "string") return null;
  if (typeof content.prompt !== "string" || typeof content.answer !== "string") return null;
  try {
    const data = JSON.parse(content.source) as { lang?: unknown; hint?: unknown; check?: unknown } | null;
    if (!data || (data.lang !== "en" && data.lang !== "es")) return null;
    return {
      lang: data.lang,
      question: {
        cardId,
        prompt: content.prompt,
        ...withHint(typeof data.hint === "string" ? data.hint : undefined),
        check: parseCheck(data.check, "card"),
        explanation: content.answer,
      },
    };
  } catch {
    return null;
  }
}

// --- The questions as a file, for a card that kept none ---------------------

/** One question of review-questions.json, by review-card id. */
export interface PublishedQuestion extends Omit<MarkedQuestion, "cardId"> {
  /** The chapter to read again after a miss. */
  href: string;
  chapter?: string;
}

/** Where the marked questions of one language are published (app/review-questions.json). */
export const reviewQuestionsPath = (locale: Locale): string =>
  `${locale === "es" ? "/es" : ""}/review-questions.json`;

export interface FetchedQuestion {
  question: MarkedQuestion;
  href?: string;
  chapter?: string;
}

const files = new Map<Locale, Promise<Record<string, unknown>>>();

/**
 * One question from the published file. null when the file has no such
 * question or could not be read. The file is fetched once per language, and
 * only when a card needs it; a failed fetch is tried again the next time.
 */
export async function fetchQuestion(cardId: string, locale: Locale): Promise<FetchedQuestion | null> {
  try {
    let file = files.get(locale);
    if (!file) {
      file = fetch(reviewQuestionsPath(locale)).then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const questions = ((await res.json()) as { questions?: unknown } | null)?.questions;
        if (!questions || typeof questions !== "object") throw new Error("no questions");
        return questions as Record<string, unknown>;
      });
      files.set(locale, file);
      file.catch(() => files.delete(locale));
    }
    const questions = await file;
    if (!Object.hasOwn(questions, cardId)) return null;
    const q = questions[cardId] as PublishedQuestion;
    const href = lessonHref(q.href);
    return {
      question: {
        cardId,
        prompt: q.prompt,
        ...withHint(q.hint),
        check: parseCheck(q.check, "card"),
        explanation: q.explanation,
      },
      ...(href ? { href, ...(q.chapter ? { chapter: q.chapter } : {}) } : {}),
    };
  } catch {
    return null;
  }
}

/** Test hook: the fetched files are module state. */
export function resetFetchedQuestions(): void {
  files.clear();
}
