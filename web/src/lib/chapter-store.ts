/**
 * Which chapters of a lesson this reader has finished, on this device.
 *
 * Kept OUTSIDE the `qc:*` namespace on purpose. Everything under `qc:*` is
 * progress: it syncs across devices and has merge rules. This is a reading
 * position, like a bookmark, and it stays with the browser it was made in.
 * Chapters are stored by number, so the record holds across a language switch.
 *
 * Everything outside this file and lesson-position.ts speaks in places on the
 * page, 0 for the first chapter. What is written to storage is the number the
 * chapter was first stored under (chapter-order.ts), which stays the same when
 * a chapter moves.
 */

import { chapterPositions, storedChapter } from "./chapter-order";

const KEY_PREFIX = "ql-read:";
const TOTAL_PREFIX = "ql-total:";
const LAST_KEY = "ql-last";
const EVENT = "ql-read-change";
const memory = new Map<string, string>();

const key = (lesson: string) => `${KEY_PREFIX}${lesson}`;

function read(lesson: string): string {
  try {
    return localStorage.getItem(key(lesson)) ?? "";
  } catch {
    return memory.get(lesson) ?? "";
  }
}

function write(lesson: string, value: string): void {
  try {
    if (value) localStorage.setItem(key(lesson), value);
    else localStorage.removeItem(key(lesson));
  } catch {
    memory.set(lesson, value);
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

const listOf = (numbers: Iterable<number>): string => [...numbers].sort((a, b) => a - b).join(",");

/** The chapters read, as a comma list of places on the page: a string, so stable for useSyncExternalStore. */
export function readSnapshot(lesson: string): string {
  return listOf(chapterPositions(lesson, parseRead(read(lesson))));
}

export function parseRead(snapshot: string): Set<number> {
  const out = new Set<number>();
  for (const part of snapshot.split(",")) {
    const n = Number(part);
    if (part !== "" && Number.isInteger(n) && n >= 0 && n < 500) out.add(n);
  }
  return out;
}

export function setChapterRead(lesson: string, index: number, isRead: boolean): void {
  const set = parseRead(read(lesson));
  const stored = storedChapter(lesson, index);
  const already = set.has(stored);
  if (isRead) set.add(stored);
  else set.delete(stored);
  // The lesson being read is the one to offer on the way back in. Marking a
  // chapter that was already read is a second look, and moves nothing.
  if (isRead && !already) setRaw(LAST_KEY, lesson);
  write(lesson, listOf(set));
}

function getRaw(k: string): string {
  try {
    return localStorage.getItem(k) ?? "";
  } catch {
    return memory.get(k) ?? "";
  }
}

function setRaw(k: string, value: string): void {
  try {
    localStorage.setItem(k, value);
  } catch {
    memory.set(k, value);
  }
}

/**
 * How many chapters a lesson has. Only the rendered lesson knows (the count
 * depends on how long each section reads), so the lesson records it when it
 * is opened, and the sidebar and the home page read it back from here.
 */
export function noteChapterTotal(lesson: string, total: number): void {
  if (getRaw(`${TOTAL_PREFIX}${lesson}`) === String(total)) return;
  setRaw(`${TOTAL_PREFIX}${lesson}`, String(total));
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** "read/total" for a lesson, or "" for one this browser has never opened. */
export function progressSnapshot(lesson: string): string {
  const total = Number(getRaw(`${TOTAL_PREFIX}${lesson}`));
  if (!Number.isInteger(total) || total <= 0) return "";
  const done = [...parseRead(readSnapshot(lesson))].filter((i) => i < total).length;
  return `${done}/${total}`;
}

export function parseProgress(snapshot: string): { read: number; total: number } | null {
  const [done, total] = snapshot.split("/").map(Number);
  return snapshot && Number.isInteger(done) && Number.isInteger(total) ? { read: done, total } : null;
}

/**
 * Make a lesson the reader's place without a chapter marked read. When an
 * opened lesson earns that is decided in lib/next-step (noteLessonOpened).
 */
export function setLastLesson(lesson: string): void {
  if (getRaw(LAST_KEY) === lesson) return;
  setRaw(LAST_KEY, lesson);
  notifyReadChange();
}

/** The reader's place: the lesson they last marked a chapter in, or began by opening. "" for none. */
export function lastLessonSnapshot(): string {
  return getRaw(LAST_KEY);
}

/** Tell every reader of the `ql-*` bookmarks that they changed (a restore from file writes them directly). */
export function notifyReadChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

export function subscribeRead(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith("ql-")) callback();
  };
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

/** The chapter to open for a reader arriving with no link to follow: the first unread one. */
export function firstUnread(readSet: Set<number>, total: number): number {
  for (let i = 0; i < total; i++) if (!readSet.has(i)) return i;
  return 0;
}
