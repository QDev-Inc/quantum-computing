/**
 * Which checks the learner has answered and had graded wrong, without ever
 * getting them right.
 *
 * A circuit check (qchallenge, qdebug, qblochtarget) enters the review
 * schedule only when it is solved, so a learner who submits wrong answers and
 * moves on has no schedule record. They did try it: an answer was graded
 * "Not quite". This is the mark that says so, and it is all it says. The
 * foot of the chapter and the section counts read it as "tried"
 * (check-progress).
 *
 * It never touches the schedule: nothing here writes under `qc:card:`, a
 * marked card is not due, not tracked and not retained, and a later solve
 * grades it exactly as it would have. A malformed attempt (a parse error, a
 * disallowed gate, an untouched starting circuit) is not an answer, and the
 * widgets do not mark it.
 *
 * Kept OUTSIDE `qc:*`, like review-peek's marks: it describes what happened
 * in this browser and does not sync. Scoped to the signed-in owner. Storage
 * failures fall back to memory, so the mark holds for the session.
 */

import { currentOwner } from "./progress-owner";
import { PROGRESS_EVENT_NAME } from "./progress-event";

const KEY_PREFIX = "ql-tried:";
const memory = new Map<string, string>();

/** This owner's marks. Exported for the progress backup, which carries them. */
export const attemptedStorageKey = () => `${KEY_PREFIX}${currentOwner()}`;

/** A stored value as a list of card ids, or null when it is not one. */
export function parseAttempted(raw: string | null | undefined): string[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "string" && id.length > 0)
      ? (parsed as string[])
      : null;
  } catch {
    return null;
  }
}

/** The raw stored value: a stable string, so it can be a store snapshot. */
export function attemptedSnapshot(): string {
  const k = attemptedStorageKey();
  try {
    return localStorage.getItem(k) ?? memory.get(k) ?? "";
  } catch {
    return memory.get(k) ?? "";
  }
}

let cache: { raw: string; ids: ReadonlySet<string> } | null = null;

function attempted(): ReadonlySet<string> {
  const raw = attemptedSnapshot();
  if (!cache || cache.raw !== raw) cache = { raw, ids: new Set(parseAttempted(raw) ?? []) };
  return cache.ids;
}

/** true when an answer to `cardId` was graded wrong in this browser. */
export function wasAttempted(cardId: string): boolean {
  return attempted().has(cardId);
}

/** How many checks carry the mark. */
export function attemptedCount(): number {
  return attempted().size;
}

/** Record that an answer to `cardId` was graded, and was wrong. */
export function markAttempted(cardId: string): void {
  if (!cardId || wasAttempted(cardId)) return;
  const k = attemptedStorageKey();
  const raw = JSON.stringify([...attempted(), cardId]);
  try {
    localStorage.setItem(k, raw);
  } catch {
    memory.set(k, raw);
  }
  // The same channel a grade announces itself on: the squares and the section
  // counts already listen to it.
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROGRESS_EVENT_NAME));
}
