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
 * it cannot stand in for recall: a prediction (or a solved source) is restored
 * while its review card is not due, and withheld once the card is due, when
 * the lesson's own widget is a graded attempt again (see `restoreGate`).
 *
 * Every record carries a hash of the fence it was made in. A fence that has
 * changed since (new options, a new starter) no longer matches, and the record
 * is ignored. Anything that does not parse as exactly one record is ignored.
 */

import { currentOwner } from "./progress-owner";
import { getCardState } from "./review-store";
import { epochDay, isDue } from "./review-schedule";

export type KeptKind = "predict" | "expect" | "cost" | "challenge" | "debug" | "run";

const KEY_PREFIX = "ql-keep:";
/** Longest source kept. A longer edit is not stored at all. */
export const MAX_KEPT_CODE = 12_000;
/** Longest stored value read back; anything longer is not a record. */
const MAX_RAW = MAX_KEPT_CODE * 2 + 400;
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

/** djb2 over the fence source, as hex: enough to notice a changed fence. */
export function sourceHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

const validId = (id: string) => id.length > 0 && id.length <= MAX_ID && !/[\u0000-\u001f\u007f]/.test(id);

/** The storage key, or null for an id that is never stored. */
export function keptKey(kind: KeptKind, id: string): string | null {
  return validId(id) ? `${KEY_PREFIX}${currentOwner()}:${kind}:${id}` : null;
}

function parseRecord(raw: string | null | undefined, hash: string): Record<string, unknown> | null {
  if (!raw || raw.length > MAX_RAW) return null;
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

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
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

/** Drop the oldest of this learner's records once there are too many. */
function prune(): void {
  try {
    const prefix = `${KEY_PREFIX}${currentOwner()}:`;
    const mine: { key: string; t: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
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

function write(key: string, record: Record<string, unknown>, nowMs: number): void {
  const raw = JSON.stringify({ v: 1, t: nowMs, ...record });
  try {
    const fresh = localStorage.getItem(key) === null;
    localStorage.setItem(key, raw);
    if (fresh) prune();
  } catch {
    memory.set(key, raw);
  }
  notify();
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
 * it were the latest.
 */
export function writeKeptSource(
  kind: KeptKind,
  id: string,
  hash: string,
  value: KeptSource,
  nowMs: number = Date.now(),
): void {
  const key = keptKey(kind, id);
  if (!key) return;
  if (value.code.length > MAX_KEPT_CODE) {
    clearKept(kind, id);
    return;
  }
  write(key, { h: hash, code: value.code, solved: value.solved }, nowMs);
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

export type Restored<T> = { kind: "restored"; value: T } | { kind: "due" } | null;

/** The pick to restore for a prediction, "due" when it is withheld, or null. */
export function loadKeptPick(
  kind: KeptKind,
  id: string,
  hash: string,
  optionCount: number,
  cardId: string,
): Restored<KeptPick> {
  const key = keptKey(kind, id);
  if (!key) return null;
  const value = parseKeptPick(readRaw(key), hash, optionCount);
  if (!value) return null;
  const gate = restoreGate(cardId);
  if (gate === "none") return null;
  return gate === "due" ? { kind: "due" } : { kind: "restored", value };
}

/**
 * The source to restore into an editor. An unsolved draft always comes back.
 * A solved one is an answer, so it follows `restoreGate`; pass no `cardId`
 * for an editor that is not graded (a runnable cell).
 */
export function loadKeptSource(kind: KeptKind, id: string, hash: string, cardId?: string): Restored<KeptSource> {
  const key = keptKey(kind, id);
  if (!key) return null;
  const value = parseKeptSource(readRaw(key), hash);
  if (!value) return null;
  if (value.solved && cardId !== undefined && restoreGate(cardId) !== "show") return { kind: "due" };
  return { kind: "restored", value };
}
