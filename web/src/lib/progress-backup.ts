/**
 * A learner's progress as a file: download it, restore it.
 *
 * Without an account, everything a learner has done lives in one browser's
 * storage. This is the way to keep a copy, or to carry it to another browser.
 *
 * The file holds two groups, kept apart because they follow different rules:
 *
 *   progress  the `qc:*` keys, in the canonical form sync uses. Restored
 *             through the SAME merge rules as cross-device sync
 *             (progress-merge), so restoring only ever adds: a flag is a
 *             union, the more recently reviewed card wins, a personal best
 *             stays the best.
 *   browser   the `ql-*` bookmarks (chapters read, reading position). These
 *             never sync, so they have their own small rules below.
 *
 * A file is untrusted input. It is read with JSON.parse only, every key must
 * belong to a known family, and every value must pass that family's check, or
 * the entry is left out. Nothing from a file is ever evaluated or rendered as
 * markup, and nothing outside the two groups can be written: not another
 * account's bucket (`qc:o:*`), not the sync or sign-in bookkeeping.
 */

import { notifyReadChange, parseRead } from "./chapter-store";
import { parsePosition } from "./lesson-position";
import { applySnapshot, exportSnapshot, mergeSnapshots, type ProgressSnapshot } from "./progress-merge";
import { parseCardState } from "./review-schedule";
import { peekedStorageKey } from "./review-peek";

export const BACKUP_FORMAT = "quantum-learner-progress";
export const BACKUP_VERSION = 1;
/** Far above any real backup (sync caps a snapshot at 256 KB), far below what would stall a tab. */
export const MAX_BACKUP_BYTES = 4_000_000;
const MAX_ENTRIES = 20_000;
const MAX_KEY_LENGTH = 300;
const MAX_VALUE_LENGTH = 20_000;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  progress: ProgressSnapshot;
  browser: Record<string, string>;
}

// --- What a key may be, and what its value must look like -------------------

const FLAG_FAMILIES = [
  "qc:section:",
  "qc:challenge:",
  "qc:predict:",
  "qc:bloch:",
  "qc:cost:",
  "qc:debug:",
  "qc:expect:",
] as const;
const CARD_KINDS = new Set(["challenge", "predict", "bloch", "cost", "debug", "expect"]);
const LESSON = /^[a-z0-9][a-z0-9-]{0,79}$/;
const PEEKED_KEY = "ql-peeked";

function parseObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const isCount = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

function validCard(raw: string): boolean {
  const card = parseCardState(raw);
  return (
    card !== null &&
    isCount(card.reps) &&
    isCount(card.lapses) &&
    isCount(card.dueEpochDay) &&
    isCount(card.lastEpochDay) &&
    card.stability >= 0 &&
    card.difficulty >= 0
  );
}

function validCardContent(raw: string): boolean {
  const c = parseObject(raw);
  if (!c || typeof c.prompt !== "string" || typeof c.answer !== "string") return false;
  if (c.kind !== undefined && !(typeof c.kind === "string" && CARD_KINDS.has(c.kind))) return false;
  return c.source === undefined || typeof c.source === "string";
}

function validMeasurement(raw: string): boolean {
  const m = parseObject(raw);
  return !!m && typeof m.gates === "number" && Number.isFinite(m.gates) && m.gates > 0;
}

function validCircuit(raw: string): boolean {
  const c = parseObject(raw);
  if (!c || c.v !== 1 || typeof c.updatedAt !== "number" || !Number.isFinite(c.updatedAt)) return false;
  if (c.deleted === true) return true;
  if (typeof c.name !== "string" || typeof c.src !== "string") return false;
  return c.theta === undefined || (typeof c.theta === "number" && Number.isFinite(c.theta));
}

/** Whether a canonical `qc:*` entry is one this site writes, with a value it could have written. */
function validProgressEntry(key: string, value: string): boolean {
  if (key === "qc:locale") return value === "en" || value === "es";
  if (key.startsWith("qc:card-content:")) return validCardContent(value);
  if (key.startsWith("qc:card:")) return validCard(value);
  if (key.startsWith("qc:measure:")) return validMeasurement(value);
  if (key.startsWith("qc:circuit:")) return validCircuit(value);
  if (key.startsWith("qc:log:day:")) return value === "1" && /^\d{1,6}$/.test(key.slice("qc:log:day:".length));
  if (FLAG_FAMILIES.some((family) => key.startsWith(family) && key.length > family.length)) return value === "1";
  // Everything else under qc:* is refused, which covers qc:o:<account>:… (another
  // account's bucket) and any family this build does not know how to check.
  return false;
}

function validPeeked(raw: string): boolean {
  const marks = parseObject(raw);
  return (
    !!marks &&
    Object.values(marks).every((due) => due === null || (typeof due === "number" && Number.isFinite(due)))
  );
}

function validBrowserEntry(key: string, value: string): boolean {
  if (key === "ql-last") return LESSON.test(value);
  if (key === PEEKED_KEY) return validPeeked(value);
  if (key.startsWith("ql-read:")) {
    return LESSON.test(key.slice("ql-read:".length)) && /^\d{1,3}(,\d{1,3})*$/.test(value);
  }
  if (key.startsWith("ql-total:")) {
    return LESSON.test(key.slice("ql-total:".length)) && /^[1-9]\d{0,2}$/.test(value);
  }
  if (key.startsWith("ql-pos:")) {
    return LESSON.test(key.slice("ql-pos:".length)) && parsePosition(value) !== null;
  }
  return false;
}

/** No control characters: a key is an identifier, never text. */
function plainKey(key: string): boolean {
  if (key.length === 0 || key.length > MAX_KEY_LENGTH) return false;
  for (let i = 0; i < key.length; i++) {
    const code = key.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return true;
}

// --- Download ---------------------------------------------------------------

/** Everything this browser holds for the current learner, as a backup file. */
export function buildBackup(nowMs: number = Date.now()): BackupFile {
  const browser: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith("ql-")) continue;
      const value = localStorage.getItem(key);
      if (value === null) continue;
      // Marks are stored per account; the file carries only this learner's, unnamed.
      if (key === peekedStorageKey()) browser[PEEKED_KEY] = value;
      else if (!key.startsWith("ql-peeked:")) browser[key] = value;
    }
  } catch {
    /* storage unavailable: the backup is simply empty */
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date(nowMs).toISOString(),
    progress: exportSnapshot(),
    browser,
  };
}

export function backupFileName(nowMs: number = Date.now()): string {
  return `quantum-learner-progress-${new Date(nowMs).toISOString().slice(0, 10)}.json`;
}

export function backupIsEmpty(file: BackupFile): boolean {
  const progress = Object.keys(file.progress).filter((key) => key !== "qc:locale");
  return progress.length === 0 && Object.keys(file.browser).length === 0;
}

// --- Restore ----------------------------------------------------------------

export type ParsedBackup =
  | { ok: true; progress: ProgressSnapshot; browser: Record<string, string>; skipped: number }
  | { ok: false; reason: "too-large" | "not-a-backup" };

/** Keep the entries of one group that pass its check; count the rest. */
function sift(
  group: unknown,
  valid: (key: string, value: string) => boolean,
  budget: { left: number },
): { kept: Record<string, string>; skipped: number } | null {
  if (typeof group !== "object" || group === null || Array.isArray(group)) return null;
  // A null-prototype target: no key from a file can ever reach Object.prototype.
  const kept: Record<string, string> = Object.create(null);
  let skipped = 0;
  for (const [key, value] of Object.entries(group)) {
    if (
      budget.left > 0 &&
      plainKey(key) &&
      typeof value === "string" &&
      value.length <= MAX_VALUE_LENGTH &&
      valid(key, value)
    ) {
      kept[key] = value;
      budget.left--;
    } else {
      skipped++;
    }
  }
  return { kept, skipped };
}

/** Read a backup file's text. Never throws; never returns an entry that failed its check. */
export function parseBackup(text: string): ParsedBackup {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, reason: "too-large" };
  const file = parseObject(text);
  if (!file || file.format !== BACKUP_FORMAT || file.version !== BACKUP_VERSION) {
    return { ok: false, reason: "not-a-backup" };
  }
  const budget = { left: MAX_ENTRIES };
  const progress = sift(file.progress, validProgressEntry, budget);
  const browser = sift(file.browser, validBrowserEntry, budget);
  if (!progress || !browser) return { ok: false, reason: "not-a-backup" };
  return {
    ok: true,
    progress: progress.kept,
    browser: browser.kept,
    skipped: progress.skipped + browser.skipped,
  };
}

function getItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * The value a bookmark should have after a restore, given what is here.
 *   ql-read    union: a chapter read in either copy is read.
 *   ql-peeked  union of marks; this browser's own mark for a card stands.
 *   the rest   (ql-total, ql-last, ql-pos) describe this browser's latest
 *              visit, so what is here stands and the file only fills gaps.
 */
function mergeBrowserValue(key: string, local: string | null, incoming: string): string {
  if (local === null) return incoming;
  if (key.startsWith("ql-read:")) {
    return [...new Set([...parseRead(local), ...parseRead(incoming)])].sort((a, b) => a - b).join(",");
  }
  if (key === PEEKED_KEY) {
    const here = parseObject(local);
    if (!here) return incoming;
    return JSON.stringify({ ...parseObject(incoming), ...here });
  }
  return local;
}

/**
 * Merge a parsed backup into this browser. Additive: nothing is removed, and
 * what is here is never replaced by something older. Returns how many stored
 * values changed.
 */
export function restoreBackup(parsed: Extract<ParsedBackup, { ok: true }>): number {
  const local = exportSnapshot();
  const incoming: ProgressSnapshot = { ...parsed.progress };
  // The language is this browser's own choice: a file must not switch it.
  if (local["qc:locale"] !== undefined) delete incoming["qc:locale"];
  let changed = applySnapshot(mergeSnapshots(local, incoming));

  let bookmarks = 0;
  for (const [fileKey, value] of Object.entries(parsed.browser)) {
    const key = fileKey === PEEKED_KEY ? peekedStorageKey() : fileKey;
    const current = getItem(key);
    const next = mergeBrowserValue(fileKey, current, value);
    if (next === current) continue;
    try {
      localStorage.setItem(key, next);
      bookmarks++;
    } catch {
      /* storage unavailable or full: this bookmark is not restored */
    }
  }
  if (bookmarks > 0) notifyReadChange();
  changed += bookmarks;
  return changed;
}
