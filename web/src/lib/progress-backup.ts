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
 *   browser   the `ql-*` bookmarks (chapters read, reading position), and
 *             what the learner wrote for each applied task. These never sync,
 *             so they have their own small rules below.
 *
 * A file is untrusted input. It is read with JSON.parse only, every key must
 * belong to a known family, and every value must pass that family's check, or
 * the entry is left out. Nothing from a file is rendered as markup, and
 * nothing outside the two groups can be written: not another account's bucket
 * (`qc:o:*`), not the sync or sign-in bookkeeping.
 *
 * Three limits on what a file can do to the review queue:
 *   - A card's exercise (`source`) is kept only when it parses as that kind of
 *     exercise and names the card it is filed under. A Python exercise is
 *     never taken from a file: /review would put the file's code in an editor
 *     with a Check button that runs it. Such a card comes back as a recall
 *     card, and the lesson stores the real exercise again when it is next read.
 *   - A card's text that this browser already holds is not replaced.
 *   - A card's dates must be ones the scheduler could have written today.
 * What remains open: a file can still add a recall card with any wording, and
 * a card reviewed today in the file beats an older one here, as it would from
 * another device. Both need the learner to choose a file made to do that.
 */

import { notifyReadChange, parseRead, readSnapshot } from "./chapter-store";
import { checkMarks } from "./check-progress";
import { checkAnchorId } from "./lesson-checks";
import { sectionCheckIds } from "./check-map";
import { getCardState } from "./review-store";
import { getSections } from "./sections";
import { SITE_URL } from "./site";
import { parsePosition } from "./lesson-position";
import { cleanTaskRecord, keptAt, keptKey, MAX_KEPT_RAW } from "./kept-work";
import { applySnapshot, exportSnapshot, mergeSnapshots, type ProgressSnapshot } from "./progress-merge";
import { MAX_DIFFICULTY, MAX_INTERVAL, epochDay, isDue, parseCardState } from "./review-schedule";
import { peekedStorageKey } from "./review-peek";
import { attemptedStorageKey, parseAttempted } from "./check-attempts";
import { parseBlochTarget } from "./bloch-target-schema";
import { parseChallenge } from "./challenge-schema";
import { parseCostEstimate } from "./cost-estimate-schema";
import { parseDebugCircuit } from "./debug-circuit-schema";
import { parseExpectation } from "./expectation-schema";
import { parsePredict } from "./predict-schema";

export const BACKUP_FORMAT = "quantum-learner-progress";
export const BACKUP_VERSION = 1;
/**
 * Sized to what the site can write. Sync caps a learner's whole snapshot at
 * 256 KB; a file holds that once more escaped and indented, plus bookmarks
 * and at most one applied-task answer per lesson (MAX_KEPT_RAW each).
 * The longest exercise in the curriculum is under 5,000 characters.
 */
export const MAX_BACKUP_BYTES = 1_000_000;
const MAX_ENTRIES = 5_000;
const MAX_KEY_LENGTH = 200;
const MAX_VALUE_LENGTH = 12_000;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  progress: ProgressSnapshot;
  browser: Record<string, string>;
  /**
   * A read-only digest per lesson, for a person or an assistant reading the
   * file: how far along it is and which check comes next. Restoring never
   * reads it (parseBackup takes only `progress` and `browser`).
   */
  summary?: Record<string, BackupSectionSummary>;
}

export interface BackupSectionSummary {
  checksTried: number;
  checksTotal: number;
  chaptersRead: number;
  cardsDueToday: number;
  /** The first check not yet tried, in reading order; null when every one has been. */
  next: { checkId: string; url: string } | null;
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
/** Each live kind's own parser: the id of the exercise a source describes, or null. */
const SOURCE_ID: Record<string, (source: string) => string | null> = {
  // A Python challenge is not taken from a file (see the header).
  challenge: (source) => {
    const spec = parseChallenge(source).spec;
    return spec && spec.tier === "ts" ? spec.id : null;
  },
  predict: (source) => parsePredict(source).spec?.id ?? null,
  bloch: (source) => parseBlochTarget(source).spec?.id ?? null,
  cost: (source) => parseCostEstimate(source).spec?.id ?? null,
  debug: (source) => parseDebugCircuit(source).spec?.id ?? null,
  expect: (source) => parseExpectation(source).spec?.id ?? null,
};
const LESSON = /^[a-z0-9][a-z0-9-]{0,79}$/;
const PEEKED_KEY = "ql-peeked";
const TRIED_KEY = "ql-tried";
/** An applied task's answer, filed without the account it is stored under here. */
const TASK_PREFIX = "ql-keep:task:";

/**
 * The keys a backup may carry, as the restore checks below accept them:
 * exact names and prefixes. Published as the backup's JSON Schema
 * (lib/agent/schemas.ts); progress-backup.test.ts holds the two together.
 */
export const BACKUP_PROGRESS_KEYS = {
  exact: ["qc:locale"],
  prefixes: ["qc:card-content:", "qc:card:", "qc:measure:", "qc:circuit:", "qc:log:day:", ...FLAG_FAMILIES],
} as const;
export const BACKUP_BROWSER_KEYS = {
  exact: ["ql-last", PEEKED_KEY, TRIED_KEY],
  prefixes: ["ql-read:", "ql-total:", "ql-pos:", TASK_PREFIX],
} as const;
/** The key a file's entry is stored under here: what is kept per account is filed unnamed. */
function storageKeyFor(fileKey: string): string {
  if (fileKey === PEEKED_KEY) return peekedStorageKey();
  if (fileKey === TRIED_KEY) return attemptedStorageKey();
  if (fileKey.startsWith(TASK_PREFIX)) return keptKey("task", fileKey.slice(TASK_PREFIX.length)) ?? fileKey;
  return fileKey;
}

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

/**
 * A card the scheduler could have written by today: reviewed no later than
 * today, and due within one interval of that review. The merge would refuse a
 * card outside this band anyway; refusing it here counts it as left out.
 */
function validCard(raw: string, today: number): boolean {
  const card = parseCardState(raw);
  if (card === null) return false;
  const interval = card.dueEpochDay - card.lastEpochDay;
  return (
    isCount(card.reps) &&
    isCount(card.lapses) &&
    isCount(card.dueEpochDay) &&
    isCount(card.lastEpochDay) &&
    card.lastEpochDay <= today &&
    interval >= 0 &&
    interval <= MAX_INTERVAL &&
    card.stability >= 0 &&
    card.difficulty >= 0 &&
    card.difficulty <= MAX_DIFFICULTY
  );
}

/**
 * A card's text as it may be stored, or null when it is not a card's text.
 * The exercise is kept only when its own parser accepts it and it is the
 * exercise this card is filed under (`<kind>:<id>`); otherwise the card is
 * kept as a recall card, with its prompt and answer alone.
 */
function cleanCardContent(cardId: string, raw: string): string | null {
  const c = parseObject(raw);
  if (!c || typeof c.prompt !== "string" || typeof c.answer !== "string") return null;
  if (c.kind !== undefined && !(typeof c.kind === "string" && Object.hasOwn(SOURCE_ID, c.kind))) return null;
  if (c.source !== undefined && typeof c.source !== "string") return null;
  if (c.kind === undefined && c.source === undefined) return raw;
  let sourceId: string | null = null;
  try {
    if (typeof c.kind === "string" && typeof c.source === "string") sourceId = SOURCE_ID[c.kind](c.source);
  } catch {
    sourceId = null;
  }
  if (sourceId !== null && cardId === `${c.kind}:${sourceId}`) return raw;
  return JSON.stringify({ prompt: c.prompt, answer: c.answer });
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

/** The value to keep for an entry, or null to leave it out. */
type Check = (key: string, value: string) => string | null;
const keepIf = (ok: boolean, value: string) => (ok ? value : null);

/** A canonical `qc:*` entry this site writes, with a value it could have written. */
const progressEntry =
  (today: number): Check =>
  (key, value) => {
    if (key === "qc:locale") return keepIf(value === "en" || value === "es", value);
    if (key.startsWith("qc:card-content:")) return cleanCardContent(key.slice("qc:card-content:".length), value);
    if (key.startsWith("qc:card:")) return keepIf(validCard(value, today), value);
    if (key.startsWith("qc:measure:")) return keepIf(validMeasurement(value), value);
    if (key.startsWith("qc:circuit:")) return keepIf(validCircuit(value), value);
    if (key.startsWith("qc:log:day:")) {
      return keepIf(value === "1" && /^\d{1,6}$/.test(key.slice("qc:log:day:".length)), value);
    }
    if (FLAG_FAMILIES.some((family) => key.startsWith(family) && key.length > family.length)) {
      return keepIf(value === "1", value);
    }
    // Everything else under qc:* is refused, which covers qc:o:<account>:… (another
    // account's bucket) and any family this build does not know how to check.
    return null;
  };

function validPeeked(raw: string): boolean {
  const marks = parseObject(raw);
  return (
    !!marks &&
    Object.values(marks).every((due) => due === null || (typeof due === "number" && Number.isFinite(due)))
  );
}

/** Graded misses (check-attempts): a list of card ids, each a plain identifier. */
function validTried(raw: string): boolean {
  const ids = parseAttempted(raw);
  return !!ids && ids.every(plainKey);
}

const browserEntry: Check = (key, value) => {
  if (key === "ql-last") return keepIf(LESSON.test(value), value);
  if (key === PEEKED_KEY) return keepIf(validPeeked(value), value);
  if (key === TRIED_KEY) return keepIf(validTried(value), value);
  if (key.startsWith(TASK_PREFIX)) return cleanTaskRecord(key.slice(TASK_PREFIX.length), value);
  if (key.startsWith("ql-read:")) {
    return keepIf(LESSON.test(key.slice("ql-read:".length)) && /^\d{1,3}(,\d{1,3})*$/.test(value), value);
  }
  if (key.startsWith("ql-total:")) {
    return keepIf(LESSON.test(key.slice("ql-total:".length)) && /^[1-9]\d{0,2}$/.test(value), value);
  }
  if (key.startsWith("ql-pos:")) {
    return keepIf(LESSON.test(key.slice("ql-pos:".length)) && parsePosition(value) !== null, value);
  }
  return null;
};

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
      // Kept picks and editor text (kept-work) are a scratch copy for this
      // browser, and stay out. An applied task's answer is up to two hours of
      // the learner's own writing, so it goes in.
      if (key.startsWith("ql-keep:")) {
        const id = key.slice(key.lastIndexOf(":") + 1);
        const record = key === keptKey("task", id) ? cleanTaskRecord(id, value, nowMs) : null;
        if (record !== null) browser[TASK_PREFIX + id] = record;
        continue;
      }
      // Marks are stored per account; the file carries only this learner's, unnamed.
      if (key === peekedStorageKey()) browser[PEEKED_KEY] = value;
      else if (key === attemptedStorageKey()) browser[TRIED_KEY] = value;
      else if (!key.startsWith("ql-peeked:") && !key.startsWith("ql-tried:")) browser[key] = value;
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
    summary: backupSummary(nowMs),
  };
}

/**
 * The link that opens a check ready to answer: its lesson plus the anchor the
 * check's widget is wrapped in. A quiz's questions share one widget, anchored
 * at its first question, so a later question links to the run of quiz ids it
 * starts from (a section carries one quiz, so the run is that quiz).
 */
function checkUrl(slug: string, ids: string[], at: number): string {
  let first = at;
  if (ids[at].startsWith("quiz:")) while (first > 0 && ids[first - 1].startsWith("quiz:")) first -= 1;
  return `${SITE_URL}/learn/${slug}#${checkAnchorId(ids[first])}`;
}

/** The digest `summary` carries, read from this browser's storage. */
export function backupSummary(nowMs: number = Date.now()): Record<string, BackupSectionSummary> {
  const today = epochDay(nowMs);
  const out: Record<string, BackupSectionSummary> = {};
  for (const section of getSections()) {
    const ids = sectionCheckIds(section.slug);
    const marks = checkMarks(ids);
    const firstUntried = marks.indexOf("-");
    out[section.slug] = {
      checksTried: [...marks].filter((m) => m !== "-").length,
      checksTotal: ids.length,
      chaptersRead: parseRead(readSnapshot(section.slug)).size,
      cardsDueToday: ids.filter((id) => {
        const state = getCardState(id);
        return state !== null && isDue(state, today);
      }).length,
      next: firstUntried < 0 ? null : { checkId: ids[firstUntried], url: checkUrl(section.slug, ids, firstUntried) },
    };
  }
  return out;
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

const maxLengthOf = (key: string): number => (key.startsWith(TASK_PREFIX) ? MAX_KEPT_RAW : MAX_VALUE_LENGTH);

/** Keep the entries of one group that pass its check; count the rest. */
function sift(
  group: unknown,
  check: Check,
  budget: { left: number },
): { kept: Record<string, string>; skipped: number } | null {
  if (typeof group !== "object" || group === null || Array.isArray(group)) return null;
  // A null-prototype target: no key from a file can ever reach Object.prototype.
  const kept: Record<string, string> = Object.create(null);
  let skipped = 0;
  for (const [key, value] of Object.entries(group)) {
    const keep =
      budget.left > 0 && plainKey(key) && typeof value === "string" && value.length <= maxLengthOf(key)
        ? check(key, value)
        : null;
    if (keep === null) {
      skipped++;
    } else {
      kept[key] = keep;
      budget.left--;
    }
  }
  return { kept, skipped };
}

/** Read a backup file's text. Never throws; never returns an entry that failed its check. */
export function parseBackup(text: string, nowMs: number = Date.now()): ParsedBackup {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, reason: "too-large" };
  const file = parseObject(text);
  if (!file || file.format !== BACKUP_FORMAT || file.version !== BACKUP_VERSION) {
    return { ok: false, reason: "not-a-backup" };
  }
  const budget = { left: MAX_ENTRIES };
  const progress = sift(file.progress, progressEntry(epochDay(nowMs)), budget);
  const browser = sift(file.browser, browserEntry, budget);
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
 *   ql-tried   union: a check answered wrong in either copy was tried.
 *   an applied task's answer: the version written last, whole. Two texts are
 *              not merged, and the one here stands on a tie.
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
  if (key === TRIED_KEY) {
    const here = parseAttempted(local);
    if (!here) return incoming;
    const merged = [...new Set([...here, ...(parseAttempted(incoming) ?? [])])];
    return merged.length === here.length ? local : JSON.stringify(merged);
  }
  if (key.startsWith(TASK_PREFIX)) return keptAt(incoming) > keptAt(local) ? incoming : local;
  return local;
}

/** Whether a parsed file holds anything to restore. A language choice alone is not progress. */
export function backupHasProgress(parsed: Extract<ParsedBackup, { ok: true }>): boolean {
  return (
    Object.keys(parsed.progress).some((key) => key !== "qc:locale") || Object.keys(parsed.browser).length > 0
  );
}

/**
 * Merge a parsed backup into this browser. Additive: nothing is removed, and
 * what is here is never replaced by something older. Returns how many stored
 * values changed.
 */
export function restoreBackup(parsed: Extract<ParsedBackup, { ok: true }>): number {
  const local = exportSnapshot();
  const incoming: ProgressSnapshot = { ...parsed.progress };
  for (const key of Object.keys(incoming)) {
    // The language is this browser's own choice, and a card's text here came
    // from the lesson itself: a file must not replace either.
    if ((key === "qc:locale" || key.startsWith("qc:card-content:")) && local[key] !== undefined) {
      delete incoming[key];
    }
  }
  let changed = applySnapshot(mergeSnapshots(local, incoming));

  let bookmarks = 0;
  for (const [fileKey, value] of Object.entries(parsed.browser)) {
    const key = storageKeyFor(fileKey);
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
