/**
 * The checks in a lesson: every fence whose answer becomes a review card.
 *
 * A check is one card in the review store. Six fences hold one graded card
 * each, a ```qcard holds one recall card, and a ```quiz holds one recall card
 * per question. This module names those cards from the fence alone, with the
 * same ids the widgets write under `qc:card:`, so the lesson renderer, the
 * committed check map and the tests all count the same things.
 *
 * It imports nothing: `rehypeChapters` runs it on the server for every
 * chapter, and the sidebar ships the map it produces.
 */

/** Fence token -> the prefix its card id carries ("" for a bare ```qcard id). */
const CHECK_PREFIX: Record<string, string> = {
  qchallenge: "challenge:",
  qpredict: "predict:",
  qblochtarget: "bloch:",
  qcostestimate: "cost:",
  qdebug: "debug:",
  qexpect: "expect:",
  qcard: "",
  quiz: "quiz:",
};

/** True for a fence that holds at least one review card when it parses. */
export function isCheckFence(lang: string): boolean {
  return Object.hasOwn(CHECK_PREFIX, lang);
}

const idOf = (value: unknown): string | null =>
  value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string"
    ? (value as { id: string }).id
    : null;

/**
 * The review-card ids a fence makes, in the order the widget shows them.
 * A fence that does not parse makes none: it renders as an error card.
 */
export function fenceCardIds(lang: string, source: string): string[] {
  if (!isCheckFence(lang)) return [];
  const prefix = CHECK_PREFIX[lang];
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    return [];
  }
  if (lang === "quiz") {
    const questions = (data as { questions?: unknown } | null)?.questions;
    if (!Array.isArray(questions)) return [];
    return questions.flatMap((q) => {
      const id = idOf(q);
      return id ? [`${prefix}${id}`] : [];
    });
  }
  const id = idOf(data);
  return id ? [`${prefix}${id}`] : [];
}

/** The minutes an applied task gives itself (quiz-schema's `minutes`), or 0. */
export function fenceTaskMinutes(lang: string, source: string): number {
  if (lang !== "quiz") return 0;
  try {
    const [first] = (JSON.parse(source) as { questions: { minutes?: unknown }[] }).questions;
    return typeof first.minutes === "number" && first.minutes > 0 ? first.minutes : 0;
  } catch {
    return 0;
  }
}

/** The element id a check's widget is wrapped in, for a link from the chapter's foot. */
export function checkAnchorId(cardId: string): string {
  return `check-${cardId.replace(/[^A-Za-z0-9_-]/g, "-")}`;
}

/** One check as a chapter carries it: its card, and the card that names its widget's anchor. */
export interface ChapterCheck {
  id: string;
  /** The first card of the same fence. A quiz's questions share one widget. */
  anchor: string;
}

/** The checks of one fence. */
export function fenceChecks(lang: string, source: string): ChapterCheck[] {
  const ids = fenceCardIds(lang, source);
  return ids.map((id) => ({ id, anchor: ids[0] }));
}

/** Read the list `rehypeChapters` stamps on a chapter. Anything else is no checks. */
export function parseChapterChecks(raw: unknown): ChapterCheck[] {
  if (typeof raw !== "string" || !raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) =>
      Array.isArray(entry) && typeof entry[0] === "string" && typeof entry[1] === "string"
        ? [{ id: entry[0], anchor: entry[1] }]
        : [],
    );
  } catch {
    return [];
  }
}

/** A check as a guide carries it: its card and the headings above it. */
export interface GuideCheck {
  id: string;
  /** Which `##` heading of the guide it sits under, counted from 0 (-1 before the first). */
  h2: number;
  /** Which `###` heading under that `##`, counted from 0 (-1 before the first). */
  h3: number;
}

/**
 * Every check in a guide's markdown, in reading order, with the headings it
 * sits under. The renderer makes a chapter of each `##` section, or of each
 * `###` part of a long one, so these two numbers place a card in its chapter
 * without depending on how long a section reads in one language.
 */
export function extractGuideChecks(markdown: string): GuideCheck[] {
  const out: GuideCheck[] = [];
  let h2 = -1;
  let h3 = -1;
  let fence: { marker: string; lang: string; body: string[] } | null = null;
  for (const line of markdown.split("\n")) {
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (close && close[1][0] === fence.marker[0] && close[1].length >= fence.marker.length) {
        for (const id of fenceCardIds(fence.lang, fence.body.join("\n"))) out.push({ id, h2, h3 });
        fence = null;
      } else fence.body.push(line);
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
    if (open) {
      fence = { marker: open[1], lang: open[2], body: [] };
      continue;
    }
    if (/^## /.test(line)) {
      h2 += 1;
      h3 = -1;
    } else if (/^### /.test(line)) h3 += 1;
  }
  return out;
}

/**
 * Lines that open a check fence where `extractGuideChecks` does not look: one
 * indented four spaces or more (inside a list item) or quoted with `>`. The
 * renderer finds a fence at any depth and gives it a square in its chapter,
 * so such a fence would be on the page and missing from the section's count.
 * Returned as 1-based line numbers; a guide must have none.
 */
export function strayCheckFences(markdown: string): number[] {
  const out: number[] = [];
  let fence: string | null = null;
  markdown.split("\n").forEach((line, at) => {
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null;
      return;
    }
    const open = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (open) {
      fence = open[1];
      return;
    }
    const deep = /^[\s>]*(?:`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
    if (deep && isCheckFence(deep[1])) out.push(at + 1);
  });
  return out;
}
