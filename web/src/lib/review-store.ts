/**
 * localStorage glue for the spaced-repetition scheduler. This is the only layer
 * that touches the clock and the browser; the scheduling math lives in the pure
 * review-schedule.ts kernel. Writes broadcast the SAME "qc-progress" event the
 * section progress store and the Challenge widget already use, so the nav badge
 * and the /review dashboard update through a single channel.
 *
 * Every storage access is guarded exactly like progress-store.ts: reads fall back
 * to null/empty, writes silently no-op when storage is unavailable (private mode,
 * SSR). The clock is injectable on every reader/writer so tests stay deterministic.
 */

import {
  type CardState,
  type Grade,
  newCard,
  schedule,
  isDue,
  epochDay,
  parseCardState,
} from "./review-schedule";
import { PROGRESS_EVENT_NAME, subscribe } from "./progress-store";
import { recordActivity } from "./activity-log";
import { requestPersistentStorage } from "./storage-persist";
import { ownedLocalKeys, toCanonicalKey, toLocalKey } from "./progress-owner";
import { lessonHref } from "./lesson-href";

export { lessonHref };

// Canonical (server-side) prefixes. Every localStorage access goes through
// toLocalKey, which scopes them to the signed-in owner's bucket — see
// progress-owner. Note the two prefixes cannot collide: "qc:card-content:"
// does not start with "qc:card:" (a hyphen follows "card", not a colon).
const CARD_PREFIX = "qc:card:";
const cardKey = (id: string) => toLocalKey(`${CARD_PREFIX}${id}`);

const CONTENT_PREFIX = "qc:card-content:";
const contentKey = (id: string) => toLocalKey(`${CONTENT_PREFIX}${id}`);

/** The graded Reps: one fence, one card, filed under `<kind>:<id>`. */
export type RepKind = "challenge" | "predict" | "bloch" | "cost" | "debug" | "expect";
/**
 * Every kind /review can re-mount for a marked attempt (see review-dashboard).
 * "recall" is a quiz question (`quiz:<id>`) or a recall card (a bare id): its
 * card id is not `recall:<id>`, so it is not a RepKind.
 */
export type CardKind = RepKind | "recall";

/** The lesson chapter a card was met in (see lib/chapter-location). */
export interface CardLocation {
  /** A same-site lesson path with the chapter's fragment: "/learn/<section>#<chapter>". */
  href?: string;
  /** The chapter's title as the learner saw it, for the link's text. */
  chapter?: string;
}

export interface CardContent extends CardLocation {
  prompt: string;
  answer: string;
  /**
   * The kind, and what /review needs to mount the card again for a marked
   * attempt: the raw fence source for a Rep, and the check with its hint for a
   * marked question (lib/marked-question.ts). Absent in content cached before
   * these fields existed, so readers must treat them as optional.
   */
  kind?: CardKind;
  source?: string;
}

/**
 * Cache a card's prompt/answer the first time it is seen in a lesson, so the
 * /review page can re-render it from the schedule alone (the schedule is keyed by
 * id only). A card can only become due after being graded — which requires having
 * seen it — so due cards are EXPECTED to have their content cached.
 *
 * That expectation is not enforced, and readers must not assume it: this write
 * can fail (quota, eviction) while the much smaller CardState write in
 * gradeCard later succeeds, and getCardContent also returns null on a corrupt
 * record. review-dashboard therefore resolves content BEFORE deriving its
 * roster, so a content-less due card falls out cleanly instead of rendering an
 * empty list item that still occupies a numbered slot.
 *
 * The location (`href`, `chapter`) is replaced by any write that carries a
 * valid one and kept by any write that carries none. Every widget calls this
 * on every mount. On a lesson page the write names the chapter as the page
 * shows it now, so a card follows the reader's language and a renamed heading.
 * On /review there is no chapter to name (useCardLocation returns nothing
 * there), and that write must not erase what the lesson recorded.
 */
export function setCardContent(id: string, content: CardContent): void {
  try {
    const next: CardContent = { ...content };
    if (!lessonHref(next.href)) {
      delete next.href;
      delete next.chapter;
      const kept = getCardContent(id);
      const keptHref = lessonHref(kept?.href);
      if (keptHref) {
        next.href = keptHref;
        if (typeof kept?.chapter === "string") next.chapter = kept.chapter;
      }
    }
    localStorage.setItem(contentKey(id), JSON.stringify(next));
  } catch {
    /* storage unavailable — the card simply won't appear on /review this session */
  }
}

export function getCardContent(id: string): CardContent | null {
  try {
    const raw = localStorage.getItem(contentKey(id));
    return raw ? (JSON.parse(raw) as CardContent) : null;
  } catch {
    return null;
  }
}

/**
 * The stored state, or null. Routed through the shared `parseCardState`, which
 * discards a corrupt-but-valid-JSON record ({}, truncated, old schema) so the
 * caller falls back to newCard() instead of building on NaN fields — the same
 * gate progress-merge and review-card read through, so every surface agrees on
 * what counts as a usable record.
 */
export function getCardState(id: string): CardState | null {
  return parseCardState(getCardStateRaw(id));
}

/**
 * The raw stored JSON string (or null). Returned verbatim so it is a stable
 * value-equal snapshot for useSyncExternalStore — parsing on every render would
 * mint a fresh object and spin React's snapshot check.
 */
export function getCardStateRaw(id: string): string | null {
  try {
    return localStorage.getItem(cardKey(id));
  } catch {
    return null;
  }
}

/**
 * Grade a card: load its state (or start a fresh one), advance the schedule, and
 * persist. Returns the new state so the widget can show "next review in N days".
 * `nowMs` is injectable for deterministic tests; production callers omit it.
 */
export function gradeCard(id: string, rating: Grade, nowMs: number = Date.now()): CardState {
  const today = epochDay(nowMs);
  const prev = getCardState(id) ?? newCard(today);
  const next = schedule(prev, rating, today);
  try {
    localStorage.setItem(cardKey(id), JSON.stringify(next));
    recordActivity(nowMs); // log the day for the Runbook (rides this dispatch)
    window.dispatchEvent(new Event(PROGRESS_EVENT_NAME));
  } catch {
    /* storage unavailable — grading still works in-session, just isn't remembered */
  }
  // There is now something worth keeping: ask the browser not to clear it.
  requestPersistentStorage();
  return next;
}

/**
 * Grade a card ONLY if it is new or currently due. Re-solving a challenge that is
 * not yet due is practice, not a spaced review, so it must not advance the
 * schedule (otherwise repeated same-session re-checks would inflate the interval).
 * Returns the new CardState when it graded, or null when the solve was a no-op.
 */
export function gradeCardIfDue(id: string, rating: Grade, nowMs: number = Date.now()): CardState | null {
  const existing = getCardState(id);
  if (existing !== null && !isDue(existing, epochDay(nowMs))) {
    // Re-practicing a not-yet-due card must not advance the schedule, but it is
    // still the learner showing up — log the active day for the Runbook graph.
    recordActivity(nowMs);
    window.dispatchEvent(new Event(PROGRESS_EVENT_NAME));
    return null;
  }
  return gradeCard(id, rating, nowMs);
}

/** Every card id that has been reviewed at least once (has stored state).
 *  Scoped to the current owner's bucket: scanning all of localStorage is what
 *  showed one learner's due cards to the next account on a shared browser. */
export function getAllCardIds(): string[] {
  try {
    const ids: string[] = [];
    for (const localKey of ownedLocalKeys()) {
      const canonical = toCanonicalKey(localKey);
      if (canonical.startsWith(CARD_PREFIX)) ids.push(canonical.slice(CARD_PREFIX.length));
    }
    return ids;
  } catch {
    return [];
  }
}

/** Every stored CardState (valid records only) — the Runbook's mastery source. */
export function getAllCardStates(): CardState[] {
  const states: CardState[] = [];
  for (const id of getAllCardIds()) {
    const s = getCardState(id);
    if (s) states.push(s);
  }
  return states;
}

/** Card ids whose due day has arrived, given the current (or injected) clock. */
export function dueCardIds(nowMs: number = Date.now()): string[] {
  const today = epochDay(nowMs);
  return getAllCardIds().filter((id) => {
    const s = getCardState(id);
    return s ? isDue(s, today) : false;
  });
}

/** Number of cards currently due — what the nav badge shows. */
export function dueCount(nowMs: number = Date.now()): number {
  return dueCardIds(nowMs).length;
}

/**
 * Human labels for each graded-Rep kind (English). Lifted here from
 * review-dashboard.tsx so the /review roster and the /workspace "Due now"
 * breakdown name a kind identically — review-dashboard imports it back.
 * Display sites that are locale-aware should prefer `kindLabel(kind, t)`.
 * Shared-module edit: the /review suite must stay green (it asserts these
 * exact English strings as the default).
 */
export const KIND_LABELS: Record<CardKind, string> = {
  challenge: "Circuit challenge",
  predict: "Prediction",
  bloch: "Bloch target",
  cost: "Cost estimate",
  debug: "Fix the circuit",
  expect: "Expectation value",
  recall: "Recall",
};

/** Locale-aware kind label via the i18n catalog. */
export function kindLabel(
  kind: CardKind | "unknown",
  t: (key: string) => string,
): string {
  if (kind === "unknown") return t("review.kindLabels.unknown");
  return t(`review.kindLabels.${kind}`);
}

/**
 * True for a marked question's card: a quiz question (`quiz:<id>`) or a recall
 * card (a bare id). Read from the id, so it holds for a card whose content was
 * cached before `kind` was stored for these.
 */
export function isRecallCard(id: string): boolean {
  return id.startsWith("quiz:") || !id.includes(":");
}

/**
 * A card's kind for a label or a count. The stored `kind` is an unchecked cast
 * at a localStorage/sync trust boundary, so it can be any string, including a
 * prototype key: own-property membership collapses every unrecognized value
 * into "unknown". With no stored kind the id says whether it is a marked
 * question.
 */
export function cardKind(id: string, kind: string | undefined): CardKind | "unknown" {
  if (kind !== undefined) return Object.hasOwn(KIND_LABELS, kind) ? (kind as CardKind) : "unknown";
  return isRecallCard(id) ? "recall" : "unknown";
}

/**
 * The due count, broken down by Rep kind — the Valve's named breakdown ("4 Circuit
 * challenge · 2 Prediction · 1 Bloch target"). A due Rep whose content was cached
 * before `kind` existed, or a card with an unrecognized kind, counts under
 * "unknown", so the parts always sum to dueCount() — workspace.ts
 * renders a FIXED key list, so a foreign bucket would vanish from the rows while
 * still inflating the headline number.
 */
export function dueByKind(nowMs: number = Date.now()): Record<CardKind | "unknown", number> {
  const counts = {} as Record<CardKind | "unknown", number>;
  for (const id of dueCardIds(nowMs)) {
    const kind = cardKind(id, getCardContent(id)?.kind);
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  return counts;
}

// Re-export so consumers subscribe to progress changes from one module.
export { subscribe, PROGRESS_EVENT_NAME };
