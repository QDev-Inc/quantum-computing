/**
 * Which chapters of a lesson this reader has finished, on this device.
 *
 * Kept OUTSIDE the `qc:*` namespace on purpose. Everything under `qc:*` is
 * progress: it syncs across devices and has merge rules. This is a reading
 * position, like a bookmark, and it stays with the browser it was made in.
 * Chapters are stored by index, so the record holds across a language switch.
 */

const KEY_PREFIX = "ql-read:";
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

/** The stored snapshot: a comma list of chapter indexes, stable for useSyncExternalStore. */
export function readSnapshot(lesson: string): string {
  return read(lesson);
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
  if (isRead) set.add(index);
  else set.delete(index);
  write(lesson, [...set].sort((a, b) => a - b).join(","));
}

export function subscribeRead(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(KEY_PREFIX)) callback();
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
