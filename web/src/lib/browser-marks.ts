// The learning marks this browser keeps outside `qc:*`: they never sync, so
// deleting or moving a learner's progress has to name them. Each family is
// written by its own module (chapter-store, lesson-position, kept-work,
// check-attempts, review-peek); browser-marks.test.ts fails when one of them
// starts a new family that this list does not know.

/** Chapters read and the place in each lesson. One set for the browser, whoever reads. */
const READING = /^ql-(?:read:|total:|pos:|last$)/;

function keysWhere(test: (key: string) => boolean): string[] {
  try {
    return Object.keys(localStorage).filter(test);
  } catch {
    return []; // storage unavailable
  }
}

export function readingKeys(): string[] {
  return keysWhere((k) => READING.test(k));
}

/** One owner's last answers and editor text, and which checks they tried or looked up. */
export function markKeys(owner: string): string[] {
  return keysWhere(
    (k) => k === `ql-tried:${owner}` || k === `ql-peeked:${owner}` || k.startsWith(`ql-keep:${owner}:`),
  );
}

/** The same mark under another owner. */
export function markKeyFor(key: string, from: string, to: string): string {
  return key.replace(`:${from}`, () => `:${to}`);
}
