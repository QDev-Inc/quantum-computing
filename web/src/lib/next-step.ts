/**
 * Which lesson a returning reader opens next. One answer for the home page,
 * the review page's empty states and /workspace, so the three cannot send the
 * same reader three ways.
 *
 *  1. The lesson they last opened, while it has unread chapters.
 *  2. Otherwise the next unfinished lesson after it on the learning path.
 *  3. Otherwise an unfinished lesson before it, but never one that comes
 *     before the first lesson they opened: a reader who began at Foundations
 *     skipped the on-ramps on purpose.
 *  4. Nothing opened yet: kind "start". Everything finished: null.
 *
 * A lesson is finished when its section is marked complete or every chapter
 * is marked read.
 */

import {
  firstUnread,
  lastLessonSnapshot,
  parseProgress,
  parseRead,
  progressSnapshot,
  readSnapshot,
} from "./chapter-store";
import { isSectionComplete } from "./progress-store";
import { getSections } from "./sections";

export interface NextLesson {
  /** "continue" for a lesson with a chapter read or the one last opened, "next" for a new one. */
  kind: "start" | "continue" | "next";
  slug: string;
  /** The chapter the lesson will open at (1-based) and how many it has; null for a lesson never opened here. */
  chapter: number | null;
  total: number | null;
}

export function readNextLesson(): NextLesson | null {
  const lessons = getSections().map((s) => {
    const progress = parseProgress(progressSnapshot(s.slug));
    const complete = isSectionComplete(s.slug);
    return {
      slug: s.slug,
      progress,
      opened: complete || progress !== null,
      done: complete || (progress !== null && progress.read >= progress.total),
    };
  });
  const describe = (at: number, kind: NextLesson["kind"]): NextLesson => {
    const { slug, progress } = lessons[at];
    return {
      kind,
      slug,
      chapter: progress ? firstUnread(parseRead(readSnapshot(slug)), progress.total) + 1 : null,
      total: progress?.total ?? null,
    };
  };

  const last = lessons.findIndex((l) => l.slug === lastLessonSnapshot());
  if (last >= 0 && !lessons[last].done) return describe(last, "continue");

  const first = lessons.findIndex((l) => l.opened);
  if (first < 0) return describe(0, "start");
  const pool = lessons.flatMap((l, i) => (i >= first && !l.done ? [i] : []));
  const at = pool.find((i) => i > last) ?? pool[0];
  if (at === undefined) return null;
  return describe(at, (lessons[at].progress?.read ?? 0) > 0 ? "continue" : "next");
}
