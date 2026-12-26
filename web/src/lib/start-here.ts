/**
 * The three places a newcomer can begin, and the quiz that settles a doubt.
 *
 * The home page's "Where to start" block asks two concrete things, each taught
 * by one on-ramp: multiply a matrix by a column by hand (Linear Algebra), and
 * turn an amplitude into a probability (Prerequisites). `canDo` is how many of
 * the two a reader of that row can already do.
 */
import type { SectionSlug } from "./glossary";

export const WHERE_TO_START_ID = "where-to-start";
export const WHERE_TO_START_HREF = `/#${WHERE_TO_START_ID}`;

export const STARTS: readonly { slug: SectionSlug; canDo: 0 | 1 | 2 }[] = [
  { slug: "00-linear-algebra", canDo: 0 },
  { slug: "00-prereqs", canDo: 1 },
  { slug: "01-foundations", canDo: 2 },
];

/**
 * The placement quiz at the end of Prerequisites, by the heading id each
 * language's lesson gives it. start-here.test.ts reads both guides.
 */
export const PLACEMENT_QUIZ_HREF = {
  en: "/learn/00-prereqs#placement-quiz",
  es: "/learn/00-prereqs#cuestionario-de-ubicacin",
} as const;
