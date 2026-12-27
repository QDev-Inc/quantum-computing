/**
 * What a learner has done with a lesson's checks, read from the review store.
 *
 * Two words. "Retained" is defined by the card's schedule record and nothing
 * else; "tried" by that record or a graded miss:
 *
 * TRIED: an answer was graded. That is a schedule record, which is written
 * when a prediction or a marked question is committed (right, wrong or "I
 * don't know") or a circuit is solved; or, for a circuit check answered wrong and never
 * solved, the browser's own mark of a graded miss (check-attempts). Opening a
 * hint, looking at an answer or reading the chapter writes neither, so none
 * of them can make a check count as tried.
 *
 * RETAINED: the card is in proven retention, the meaning the Runbook and
 * /workspace already give the word: its interval has reached
 * RETENTION_STABILITY (three weeks). An interval grows only when a card is
 * answered correctly on or after its due day, so it takes several correct
 * reviews spread over weeks to get there. Everything that is not recall
 * keeps a card out or takes it out: a miss sets the interval back to one
 * day, and so does a solve after "Show a correct answer" on /review, which
 * is graded as a miss (review-peek). Answering again before a card is due
 * changes nothing (gradeCardIfDue).
 *
 * Reading is not part of either. A section is "complete" when its chapters
 * are read, as before; these counts sit beside that mark.
 */

import type { CardState } from "./review-schedule";
import { getCardState } from "./review-store";
import { wasAttempted } from "./check-attempts";
import { RETENTION_STABILITY } from "./runbook";

export const isTried = (state: CardState | null, missed = false): boolean => state !== null || missed;

export const isRetained = (state: CardState | null): boolean =>
  state !== null && state.stability >= RETENTION_STABILITY;

// A type alias, not an interface: it is passed to `t()` as its values.
export type CheckCounts = {
  total: number;
  tried: number;
  retained: number;
};

/**
 * Whether a section's count is shown, in the sidebar and on /workspace alike:
 * it has checks, and the section has been started. `started` is the reading
 * half (the section is complete, or a chapter of it is read); one check
 * tried starts it too.
 */
export function showsChecks(counts: Pick<CheckCounts, "total" | "tried">, started: boolean): boolean {
  return counts.total > 0 && (started || counts.tried > 0);
}

/**
 * One character per card, in order: "-" untried, "t" tried, "r" retained (and
 * so tried). A string, so it is a stable snapshot for useSyncExternalStore.
 */
export function checkMarks(
  ids: readonly string[],
  read: (id: string) => CardState | null = getCardState,
  missed: (id: string) => boolean = wasAttempted,
): string {
  let out = "";
  for (const id of ids) {
    const state = read(id);
    out += isRetained(state) ? "r" : isTried(state, missed(id)) ? "t" : "-";
  }
  return out;
}

/** Count a `checkMarks` string. */
export function countMarks(marks: string): CheckCounts {
  let tried = 0;
  let retained = 0;
  for (const mark of marks) {
    if (mark !== "-") tried += 1;
    if (mark === "r") retained += 1;
  }
  return { total: marks.length, tried, retained };
}

export function checkCounts(
  ids: readonly string[],
  read: (id: string) => CardState | null = getCardState,
  missed: (id: string) => boolean = wasAttempted,
): CheckCounts {
  return countMarks(checkMarks(ids, read, missed));
}
