/**
 * What a learner last did in a lesson's widgets, kept in this browser so a
 * reload does not wipe it: the last pick and its verdict on a prediction, the
 * last answer to a marked question (a quiz question or a recall card), the
 * result of a finished quiz, and the last text in a challenge, debug or
 * runnable editor.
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
 *   - a prediction or a marked question is restored while its card is not due,
 *     and withheld once the card is due, when the lesson's own widget is a
 *     graded attempt again;
 *   - an editor's text is withheld when its card is due and the text was
 *     written before the card's due day. Text written on or after the due day
 *     is this review's own work and comes back;
 *   - a pick older than the card's last grade is dropped: the card was
 *     answered somewhere else since (on /review), so it is no longer the
 *     learner's last answer.
 * A quiz result has no such gate: it says which questions were missed and
 * never what their answers are, so it stays after the cards come due. An
 * applied task's result also offers the full reply, which does hold answers,
 * so opening that marks every unanswered question as seen (quiz.tsx).
 * A withheld record is still returned, marked "due", so the widget can offer
 * it on request; the widget marks the card as peeked when it does.
 *
 * Every record carries a hash of the parts of its fence that decide whether
 * it still fits (the program and options, the starter and target), and not
 * the prompt or hints: those are translated, and a record made in one
 * language fits the same widget in the other. A marked question is the
 * exception: its options and its prompt are its content, so its hash covers
 * them, and an answer given in one language is not shown in the other. A fence
 * that has changed since no longer matches, and the record is ignored.
 * Anything that does not parse as exactly one record is ignored.
 */

import { currentOwner } from "./progress-owner";
import { getCardState } from "./review-store";
import { epochDay, isDue } from "./review-schedule";
import { canMark, type AnswerCheck, type Attempt } from "./answer-check";

export type KeptKind = "predict" | "expect" | "cost" | "challenge" | "debug" | "run" | "mark" | "quiz";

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

/** A finished quiz: which questions were missed, by id. No text, so it reads the same in both languages. */
export interface KeptQuiz {
  missed: string[];
}

/** The last answer to a marked question. Its verdict is marked again on reading. */
export interface KeptMark {
  /** What was committed; null for "I don't know". */
  attempt: Attempt | null;
  /**
   * Whether the FIRST answer of this run was right. A quiz counts this one, so
   * trying a question again after its answer was shown does not raise a score.
   */
  first: boolean;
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

/** A stored answer to a marked question, or null when it does not fit the check. */
export function parseKeptMark(raw: string | null | undefined, hash: string, check: AnswerCheck): KeptMark | null {
  const p = parseRecord(raw, hash);
  if (!p || typeof p.first !== "boolean") return null;
  if (p.skip === true) return { attempt: null, first: p.first };
  const attempt: Attempt | null = Array.isArray(p.pick)
    ? { picks: [...new Set(p.pick as number[])] }
    : Array.isArray(p.entries) && p.entries.every((e) => typeof e === "string")
      ? { entries: p.entries as string[] }
      : null;
  return attempt && canMark(check, attempt) ? { attempt, first: p.first } : null;
}

/** A stored source, or null. */
export function parseKeptSource(raw: string | null | undefined, hash: string): KeptSource | null {
  const p = parseRecord(raw, hash);
  if (!p || typeof p.code !== "string" || p.code.length > MAX_KEPT_CODE) return null;
  return { code: p.code, solved: p.solved === true };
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
    memory.delete(key);
    if (fresh) prune();
  } catch {
    // The write failed (quota, private mode). Keep the new record for this
    // visit, and drop the stored one: it is now older than what the learner
    // has, and must not come back after a reload as their last version.
    memory.set(key, raw);
    try {
      localStorage.removeItem(key);
    } catch {
      /* storage unavailable */
    }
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

/** Keep a marked question's last answer. `cardId` is the question's review card. */
export function writeKeptMark(cardId: string, hash: string, value: KeptMark, nowMs: number = Date.now()): void {
  const key = keptKey("mark", cardId);
  if (!key) return;
  const { attempt, first } = value;
  const answer = attempt === null ? { skip: true } : "picks" in attempt ? { pick: attempt.picks } : { entries: attempt.entries };
  write(key, { h: hash, ...answer, first }, nowMs);
}

const quizFit = (ids: readonly string[]) => fitHash("quiz", ids);

/** Keep the result of a finished quiz, filed under its first question. */
export function writeKeptQuiz(ids: readonly string[], value: KeptQuiz, nowMs: number = Date.now()): void {
  const key = keptKey("quiz", ids[0]);
  if (key) write(key, { h: quizFit(ids), missed: value.missed }, nowMs);
}

/** The last finished result of the quiz with these questions, or null. */
export function loadKeptQuiz(ids: readonly string[]): KeptQuiz | null {
  const key = keptKey("quiz", ids[0]);
  const p = key ? parseRecord(readRaw(key), quizFit(ids)) : null;
  if (!p || !Array.isArray(p.missed) || !p.missed.every((id) => ids.includes(id as string))) return null;
  return { missed: [...new Set(p.missed as string[])] };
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
  return gateAnswer(keptKey(kind, id), hash, (raw) => parseKeptPick(raw, hash, optionCount), cardId, nowMs);
}

/** The same rule for a marked question, whose record is filed under its card. */
export function loadKeptMark(
  cardId: string,
  hash: string,
  check: AnswerCheck,
  nowMs: number = Date.now(),
): Restored<KeptMark> {
  return gateAnswer(keptKey("mark", cardId), hash, (raw) => parseKeptMark(raw, hash, check), cardId, nowMs);
}

function gateAnswer<T>(
  key: string | null,
  hash: string,
  parse: (raw: string | null) => T | null,
  cardId: string,
  nowMs: number,
): Restored<T> {
  if (!key) return null;
  const raw = readRaw(key);
  const value = parse(raw);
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
