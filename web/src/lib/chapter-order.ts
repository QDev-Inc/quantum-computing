/**
 * Which number a chapter is stored under.
 *
 * `ql-read` and `ql-pos` name a chapter by a number. That number was the
 * chapter's place on the page, so moving a chapter would have moved every mark
 * a learner had already made: a finished References would have turned into a
 * finished quiz. A chapter therefore keeps the number it was first stored
 * under for good, and this file holds the page order for each lesson whose
 * chapters have moved since.
 *
 * Nothing stored is ever rewritten. A record made before a move, a backup file
 * downloaded before it, and a tab still running the older page all mean the
 * same chapters they always did.
 *
 * TO MOVE A CHAPTER: list the lesson here, as the stored numbers in the order
 * the page now shows them. A chapter that is ADDED takes the next number no
 * chapter has used, wherever on the page it goes. chapter-order.test.ts holds
 * every lesson's chapters against the numbers they are stored under and fails
 * until this file agrees.
 */
const PAGE_ORDER: Record<string, readonly number[]> = {
  // "Check yourself" (11) moved from the end to before "Hands-On Exercises" (8).
  "00-linear-algebra": [0, 1, 2, 3, 4, 5, 6, 7, 11, 8, 9, 10],
};

const orderOf = (lesson: string): readonly number[] | null =>
  Object.hasOwn(PAGE_ORDER, lesson) ? PAGE_ORDER[lesson] : null;

/** The number the chapter at this place on the page is stored under. */
export function storedChapter(lesson: string, position: number): number {
  return orderOf(lesson)?.[position] ?? position;
}

/** Where on the page the chapter stored under this number is now. */
export function chapterPosition(lesson: string, stored: number): number {
  const at = orderOf(lesson)?.indexOf(stored) ?? -1;
  return at < 0 ? stored : at;
}
