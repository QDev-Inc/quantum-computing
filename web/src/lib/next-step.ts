/**
 * Which lesson a returning reader opens next. One answer for the home page,
 * the review page's empty states and /workspace, so the three cannot send the
 * same reader three ways.
 *
 *  1. The lesson that is their place (`ql-last`), while it has unread chapters.
 *  2. Otherwise a lesson after it on the learning path: one they are partway
 *     through, or else the next unfinished one.
 *  3. Otherwise an unfinished lesson before it, but never one that comes
 *     before the first lesson they started: a reader who began at Foundations
 *     skipped the on-ramps on purpose. Looking something up in a lesson does
 *     not start it; reading a chapter or finishing it does.
 *  4. Nothing started: kind "start". Everything finished: null.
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
  setLastLesson,
} from "./chapter-store";
import { isSectionComplete } from "./progress-store";
import { getSections } from "./sections";

export interface NextLesson {
  /** "continue" for a lesson partway read or the reader's place, "next" for a new one. */
  kind: "start" | "continue" | "next";
  slug: string;
  /** The chapter the lesson will open at (1-based) and how many it has; null for a lesson never opened here. */
  chapter: number | null;
  total: number | null;
}

interface LessonState {
  slug: string;
  progress: { read: number; total: number } | null;
  started: boolean;
  done: boolean;
}

function lessonState(slug: string): LessonState {
  const progress = parseProgress(progressSnapshot(slug));
  const complete = isSectionComplete(slug);
  return {
    slug,
    progress,
    started: complete || (progress !== null && progress.read > 0),
    done: complete || (progress !== null && progress.read >= progress.total),
  };
}

export function readNextLesson(): NextLesson | null {
  const lessons = getSections().map((s) => lessonState(s.slug));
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

  const first = lessons.findIndex((l) => l.started);
  if (first < 0) return describe(0, "start");
  const pool = lessons.flatMap((l, i) => (i >= first && !l.done ? [i] : []));
  const pick = (at: number[]) => at.find((i) => lessons[i].started) ?? at[0];
  const at = pick(pool.filter((i) => i > last)) ?? pick(pool);
  if (at === undefined) return null;
  return describe(at, lessons[at].started ? "continue" : "next");
}

/**
 * The reader opened a lesson, not by a link to a point inside it. It becomes
 * their place, so someone who leaves halfway through chapter 1 comes back to
 * it, but only while they have no other lesson to go on with: opening one
 * never costs a reader the lesson they are partway through, and opening a
 * finished one is a second look. Reading a chapter moves the place in any case
 * (setChapterRead).
 */
export function noteLessonOpened(slug: string): void {
  if (lessonState(slug).done) return;
  const next = readNextLesson();
  if (next && next.slug !== slug && lessonState(next.slug).started) return;
  setLastLesson(slug);
}
