/**
 * Where a marked question is taught, and every marked question as one file.
 *
 * The chapter a `review` reference names, with its title: the link after a
 * missed question. The reference is "<lesson>#<heading id>", in the language of
 * the guide it is written in, and may point at another lesson.
 *
 * SERVER ONLY: it reads the guides from disk. The lesson renderer and the
 * review-questions.json route call it at build and hand the result on.
 */
import fs from "node:fs";
import path from "node:path";
import type { Locale } from "@/i18n/types";
import { guideFences } from "./agent/guide-fences";
import { parseCard } from "./card-schema";
import { getContent } from "./content";
import { extractHeadings } from "./extract-headings";
import { fromCard, fromQuiz, reviewHref, type MarkedQuestion, type PublishedQuestion } from "./marked-question";
import { parseQuiz } from "./quiz-schema";
import { getSectionBySlug, getSections } from "./sections";

export interface ReviewChapter {
  href: string;
  /** The heading's own words; absent when the guide has no such heading. */
  chapter?: string;
}

const REPO_ROOT = path.resolve(process.cwd(), "..");

function headingTitle(ref: string, locale: Locale): string | undefined {
  const [slug, heading] = ref.split("#");
  const section = getSectionBySlug(slug);
  if (!section) return undefined;
  try {
    const file = path.join(REPO_ROOT, section.dirName, locale === "es" ? "GUIDE.es.md" : "GUIDE.md");
    return extractHeadings(fs.readFileSync(file, "utf-8")).find((h) => h.slug === heading)?.text;
  } catch {
    return undefined;
  }
}

export function reviewChapter(ref: string, locale: Locale): ReviewChapter {
  const chapter = headingTitle(ref, locale);
  return { href: reviewHref(ref), ...(chapter ? { chapter } : {}) };
}

/** Every question of a quiz fence, by question id, with where it is taught. */
export function quizReviews(source: string, locale: Locale): Record<string, ReviewChapter> {
  return Object.fromEntries(parseQuiz(source).questions.map((q) => [q.id, reviewChapter(q.review, locale)]));
}

export interface ReviewQuestions {
  version: 1;
  lang: Locale;
  questions: Record<string, PublishedQuestion>;
}

/**
 * review-questions.json: every quiz question and recall card of the course in
 * one language, by review-card id. /review fetches it when a due card kept no
 * question it can ask: one cached before questions were marked, or cached in
 * the other language. It holds the key, because the browser does the marking;
 * the files written for an AI agent are curriculum.json and
 * curriculum-answers.json, which keep the two apart.
 */
export async function reviewQuestions(locale: Locale): Promise<ReviewQuestions> {
  const questions: Record<string, PublishedQuestion> = {};
  const add = ({ cardId, ...question }: MarkedQuestion, where: ReviewChapter) => {
    questions[cardId] = { ...question, ...where };
  };
  for (const section of getSections()) {
    const content = await getContent(section.slug);
    if (!content) continue;
    const guide = locale === "es" ? content.markdownEs : content.markdown;
    const headings = extractHeadings(guide);
    for (const fence of guideFences(guide)) {
      if (fence.lang === "quiz") {
        for (const q of parseQuiz(fence.body).questions) add(fromQuiz(q), reviewChapter(q.review, locale));
      } else if (fence.lang === "qcard") {
        const { spec } = parseCard(fence.body);
        // The heading it sits under: fence.start counts lines from 0, a heading from 1.
        const above = headings.filter((h) => h.line <= fence.start).at(-1);
        if (!spec || !above) continue;
        add(fromCard(spec), { href: reviewHref(`${section.slug}#${above.slug}`), chapter: above.text });
      }
    }
  }
  return { version: 1, lang: locale, questions };
}
