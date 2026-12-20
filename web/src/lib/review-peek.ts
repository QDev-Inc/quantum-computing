/**
 * Which review cards the learner has looked up the answer for, in the card's
 * current due window.
 *
 * /review offers "Stuck? Show a correct answer" under every live re-attempt.
 * A solve after opening it is reading, not recall, so the widgets grade it
 * "again" (see ratingForSolve / ratingForPrediction). The mark has to outlive
 * the page that set it: a learner who peeks, reloads, or opens the card's
 * lesson and solves it there has still seen the answer. So it is stored, and
 * every widget reads it at the moment it grades, on any surface.
 *
 * A mark records the card's dueEpochDay when the answer was shown. Grading
 * always moves dueEpochDay past today, so the next due window starts unmarked
 * with no cleanup step: a stale mark simply no longer matches.
 *
 * Kept OUTSIDE `qc:*`, like chapter-store's bookmarks: everything under `qc:*`
 * syncs across devices, and this describes what one browser showed. It is
 * scoped to the signed-in owner so one account's peek never marks another's
 * card on a shared browser. Storage failures fall back to memory, so the mark
 * still holds for the rest of the session in private mode.
 */

import { currentOwner } from "./progress-owner";
import { getCardState } from "./review-store";

const KEY_PREFIX = "ql-peeked:";
const memory = new Map<string, string>();

type Marks = Record<string, number | null>;

/** This owner's marks. Exported for the progress backup, which carries them. */
export const peekedStorageKey = () => `${KEY_PREFIX}${currentOwner()}`;
const storageKey = peekedStorageKey;

/** The window a mark belongs to: the card's due day, or null for a card with no schedule yet. */
function dueWindow(cardId: string): number | null {
  return getCardState(cardId)?.dueEpochDay ?? null;
}

function readMarks(): Marks {
  const k = storageKey();
  let raw: string | null | undefined;
  try {
    raw = localStorage.getItem(k);
  } catch {
    raw = memory.get(k);
  }
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Marks) : {};
  } catch {
    return {};
  }
}

function writeMarks(marks: Marks): void {
  const k = storageKey();
  const raw = JSON.stringify(marks);
  try {
    localStorage.setItem(k, raw);
  } catch {
    memory.set(k, raw);
  }
}

/** Record that the answer to `cardId` was shown in its current due window. */
export function markPeeked(cardId: string): void {
  const marks = readMarks();
  const due = dueWindow(cardId);
  if (Object.hasOwn(marks, cardId) && marks[cardId] === due) return;
  // One entry per card: a newer mark replaces the stale one from an old window.
  writeMarks({ ...marks, [cardId]: due });
}

/**
 * true when the answer to `cardId` was shown in the card's CURRENT due window.
 * Call it before grading: grading moves the window, after which this is false.
 */
export function wasPeeked(cardId: string): boolean {
  const marks = readMarks();
  return Object.hasOwn(marks, cardId) && marks[cardId] === dueWindow(cardId);
}
