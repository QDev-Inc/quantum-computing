/**
 * What a learner last did in a lesson's widgets, kept in this browser so a
 * reload does not wipe it: the last pick and its verdict on a prediction, and
 * the last text in a challenge, debug or runnable editor.
 *
 * Kept OUTSIDE `qc:*`, under `ql-keep:`. Everything under `qc:*` syncs and
 * counts as progress; this is a scratch copy for one browser. It is read by
 * the lesson widgets only. /review never reads or writes it, so a review is
 * always a blank attempt, and nothing here is graded, scheduled or counted.
 *
 * A stored answer is the answer. So a record is handed back only while showing
 * it cannot stand in for recall. The decision is made from the review card and
 * the time the record was written, never from what the record says about
 * itself:
 *   - a prediction is restored while its card is not due, and withheld once
 *     the card is due, when the lesson's own widget is a graded attempt again;
 *   - an editor's text is withheld when its card is due and the text was
 *     written before the card's due day. Text written on or after the due day
 *     is this review's own work and comes back;
 *   - a pick older than the card's last grade is dropped: the card was
 *     answered somewhere else since (on /review), so it is no longer the
 *     learner's last answer.
 * A withheld record is still returned, marked "due", so the widget can offer
 * it on request; the widget marks the card as peeked when it does.
 *
 * The answer written for an applied task ("task") is the exception, with a
 * runnable cell's text ("run"): it is the learner's own piece of work and not
 * the site's answer, so it always comes back, and it is never pruned.
 * Its card asks a shorter question on /review, where the text never shows.
 * It is also the one kind that goes into the progress backup (progress-backup).
 *
 * Every record carries a hash of the parts of its fence that decide whether
 * it still fits (the program and options, the starter and target), and not
 * the prompt or hints: those are translated, and a record made in one
 * language fits the same widget in the other. A fence that has changed since
 * no longer matches, and the record is ignored. Anything that does not parse
 * as exactly one record is ignored.
 */

import { currentOwner } from "./progress-owner";
import { getCardState } from "./review-store";
import { epochDay, isDue } from "./review-schedule";

export type KeptKind = "predict" | "expect" | "cost" | "challenge" | "debug" | "run" | "task";

const KEY_PREFIX = "ql-keep:";
/** Longest source kept. A longer edit is not stored at all. */
export const MAX_KEPT_CODE = 12_000;
/** Longest stored value read back; anything longer is not a record. */
export const MAX_KEPT_RAW = MAX_KEPT_CODE * 2 + 400;
/** Most records one learner keeps; the oldest go first. */
export const MAX_KEPT_ENTRIES = 300;
const MAX_ID = 120;
const MAX_PICKS = 64;
const MAX_OPTION = 4096;

const memory = new Map<string, string>();
const listeners = new Set<() => void>();

export interface KeptPick {
  /** Option indices the learner locked in. */
  pick: number[];
  correct: boolean;
}

export interface KeptSource {
  code: string;
  /** This exact text was graded as solved. Cleared by the next edit. */
  solved: boolean;
}

/** djb2 over a text, as hex: enough to notice a changed fence. */
export function sourceHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

/**
 * The hash a record is validated against: over the given parts of a fence
 * only. Pass what decides whether an old record still fits and nothing that
 * is translated.
 */
export function fitHash(...parts: unknown[]): string {
  return sourceHash(JSON.stringify(parts));
}

const validId = (id: string) => id.length > 0 && id.length <= MAX_ID && !/[\u0000-\u001f\u007f]/.test(id);

/** The storage key, or null for an id that is never stored. */
export function keptKey(kind: KeptKind, id: string): string | null {
  return validId(id) ? `${KEY_PREFIX}${currentOwner()}:${kind}:${id}` : null;
}

/** The epoch-day a record was written on, or 0 for one with no usable stamp. */
function writtenDay(p: Record<string, unknown>): number {
  return typeof p.t === "number" && Number.isFinite(p.t) && p.t > 0 ? epochDay(p.t) : 0;
}

function parseRecord(raw: string | null | undefined, hash: string): Record<string, unknown> | null {
  if (!raw || raw.length > MAX_KEPT_RAW) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const p = parsed as Record<string, unknown>;
  if (p.v !== 1 || p.h !== hash) return null;
  return p;
}

/** A stored pick for a fence with `optionCount` options, or null. */
export function parseKeptPick(
  raw: string | null | undefined,
  hash: string,
  optionCount: number,
): KeptPick | null {
  const p = parseRecord(raw, hash);
  if (!p || typeof p.correct !== "boolean" || !Array.isArray(p.pick)) return null;
  if (p.pick.length === 0 || p.pick.length > MAX_PICKS) return null;
  const limit = Math.min(optionCount, MAX_OPTION);
  if (!p.pick.every((n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < limit)) return null;
  const pick = [...new Set(p.pick as number[])].sort((a, b) => a - b);
  return { pick, correct: p.correct };
}

/** A stored source, or null. */
export function parseKeptSource(raw: string | null | undefined, hash: string): KeptSource | null {
  const p = parseRecord(raw, hash);
  if (!p || typeof p.code !== "string" || p.code.length > MAX_KEPT_CODE) return null;
  return { code: p.code, solved: p.solved === true };
}

const TASK_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** An applied task's record hashes its id: the brief is prose, and can be reworded. */
export const taskFit = (id: string): string => fitHash(id);

/**
 * An applied task's record as a backup may carry it, rebuilt from the fields
 * this module reads, or null when it is not one. A time stamp ahead of the
 * clock is set back to now, so a file cannot outrank everything typed later.
 */
export function cleanTaskRecord(id: string, raw: string, nowMs: number = Date.now()): string | null {
  if (!TASK_ID.test(id)) return null;
  const value = parseKeptSource(raw, taskFit(id));
  if (!value || !value.code.trim()) return null;
  const t = keptAt(raw);
  return JSON.stringify({ v: 1, t: Math.min(t, nowMs), h: taskFit(id), code: value.code, solved: false });
}

/** When a record was written, in milliseconds, or 0. */
export function keptAt(raw: string): number {
  try {
    const t = (JSON.parse(raw) as { t?: unknown } | null)?.t;
    return typeof t === "number" && Number.isFinite(t) && t > 0 ? t : 0;
  } catch {
    return 0;
  }
}

/** Storage first; the in-memory copy stands in where storage has none. */
function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function notify(): void {
  listeners.forEach((cb) => cb());
}

/** Called after any record is written or removed. */
export function subscribeKept(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Drop the oldest of this learner's records once there are too many. An
 * applied task's answer is never dropped: there is at most one per lesson.
 */
function prune(): void {
  try {
    const prefix = `${KEY_PREFIX}${currentOwner()}:`;
    const mine: { key: string; t: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(prefix) || key.startsWith(`${prefix}task:`)) continue;
      let t = 0;
      try {
        const stamp = (JSON.parse(localStorage.getItem(key) ?? "") as { t?: unknown })?.t;
        if (typeof stamp === "number" && Number.isFinite(stamp)) t = stamp;
      } catch {
        /* unreadable: oldest */
      }
      mine.push({ key, t });
    }
    if (mine.length <= MAX_KEPT_ENTRIES) return;
    mine.sort((a, b) => a.t - b.t);
    for (const { key } of mine.slice(0, mine.length - MAX_KEPT_ENTRIES)) localStorage.removeItem(key);
  } catch {
    /* storage unavailable: nothing to prune */
  }
}

/** False when only this visit holds the record, because the browser refused it. */
function write(key: string, record: Record<string, unknown>, nowMs: number): boolean {
  const raw = JSON.stringify({ v: 1, t: nowMs, ...record });
  let stored = true;
  try {
    const fresh = localStorage.getItem(key) === null;
    localStorage.setItem(key, raw);
    memory.delete(key);
    if (fresh) prune();
  } catch {
    // The write failed (quota, private mode). Keep the new record for this
    // visit, and drop the stored one: it is now older than what the learner
    // has, and must not come back after a reload as their last version.
    memory.set(key, raw);
    stored = false;
    try {
      localStorage.removeItem(key);
    } catch {
      /* storage unavailable */
    }
  }
  notify();
  return stored;
}

/** Whether a record exists for this visit only: the browser would not store it. */
export function keptForVisitOnly(kind: KeptKind, id: string): boolean {
  const key = keptKey(kind, id);
  return key !== null && memory.has(key);
}

/** Forget what was kept for this widget. */
export function clearKept(kind: KeptKind, id: string): void {
  const key = keptKey(kind, id);
  if (!key) return;
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
  notify();
}

/** Keep a locked-in pick and its verdict. */
export function writeKeptPick(
  kind: KeptKind,
  id: string,
  hash: string,
  value: KeptPick,
  nowMs: number = Date.now(),
): void {
  const key = keptKey(kind, id);
  if (!key) return;
  const pick = value.pick.filter((n) => Number.isInteger(n) && n >= 0 && n < MAX_OPTION).slice(0, MAX_PICKS);
  if (pick.length === 0) return;
  write(key, { h: hash, pick, correct: value.correct }, nowMs);
}

/**
 * Keep an editor's text. Text past the cap is not stored, and the record it
 * would have replaced is removed: an older version must not come back as if
 * it were the latest. Returns whether the text will survive a reload.
 */
export function writeKeptSource(
  kind: KeptKind,
  id: string,
  hash: string,
  value: KeptSource,
  nowMs: number = Date.now(),
): boolean {
  const key = keptKey(kind, id);
  if (!key) return false;
  if (value.code.length > MAX_KEPT_CODE) {
    clearKept(kind, id);
    return false;
  }
  return write(key, { h: hash, code: value.code, solved: value.solved }, nowMs);
}

/**
 * Whether a stored answer may be shown for a card.
 *   "show"  the card has been graded and is not due: showing the answer
 *           changes nothing, because a commit now is practice and not graded.
 *   "due"   the card is due: the widget is a graded attempt, so it starts blank.
 *   "none"  there is no card (progress was cleared, or never graded): blank.
 */
export function restoreGate(cardId: string, nowMs: number = Date.now()): "show" | "due" | "none" {
  const state = getCardState(cardId);
  if (state === null) return "none";
  return isDue(state, epochDay(nowMs)) ? "due" : "show";
}

/**
 * "restored": show it. `carried` marks text written before the card's
 * current due day: if the card comes due while it is on screen, a solve from
 * it is graded as assisted.
 * "due": withheld because the card is due; `value` is offered on request.
 */
export type Restored<T> =
  | { kind: "restored"; value: T; carried?: boolean }
  | { kind: "due"; value: T }
  | null;

/**
 * The pick to restore for a prediction, "due" when it is withheld, or null.
 * A pick written before the card's last grade is not the learner's latest
 * answer (the card was answered on /review since) and is not returned.
 */
export function loadKeptPick(
  kind: KeptKind,
  id: string,
  hash: string,
  optionCount: number,
  cardId: string,
  nowMs: number = Date.now(),
): Restored<KeptPick> {
  const key = keptKey(kind, id);
  if (!key) return null;
  const raw = readRaw(key);
  const value = parseKeptPick(raw, hash, optionCount);
  if (!value) return null;
  const card = getCardState(cardId);
  if (card === null) return null;
  if (card.lastEpochDay > writtenDay(parseRecord(raw, hash) ?? {})) return null;
  return isDue(card, epochDay(nowMs)) ? { kind: "due", value } : { kind: "restored", value };
}

/**
 * The source to restore into an editor. Pass no `cardId` for an editor that
 * is not graded (a runnable cell): its text always comes back.
 *
 * For a graded editor the card decides. Whether the text was marked solved
 * does not: one keystroke after a solve clears that mark and leaves the
 * solution in place. So while the card is due, any text written before the
 * due day is withheld. With no card, only text marked solved is withheld.
 */
export function loadKeptSource(
  kind: KeptKind,
  id: string,
  hash: string,
  cardId?: string,
  nowMs: number = Date.now(),
): Restored<KeptSource> {
  const key = keptKey(kind, id);
  if (!key) return null;
  const raw = readRaw(key);
  const value = parseKeptSource(raw, hash);
  if (!value) return null;
  if (cardId === undefined) return { kind: "restored", value };
  const card = getCardState(cardId);
  if (card === null) return value.solved ? { kind: "due", value } : { kind: "restored", value };
  const carried = writtenDay(parseRecord(raw, hash) ?? {}) < card.dueEpochDay;
  if (isDue(card, epochDay(nowMs)) && (carried || value.solved)) return { kind: "due", value };
  return { kind: "restored", value, carried };
}
