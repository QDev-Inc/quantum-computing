/**
 * What the lesson page needs to know about its chapters before any of them is
 * open: each one's id, title and minutes, and the notebooks that practise it.
 *
 * Built at the server from the chapters the renderer made (agent/chapters.ts)
 * and the content manifest. The client reads it for the lesson's length, the
 * time left, the name on the continue button and the practice links.
 */
import { extractHeadings, type Heading } from "./extract-headings";
import { getManifestSections, notebookLinkHref } from "./manifest";

export interface PracticeNotebook {
  filename: string;
  title: string;
  runnable: boolean;
  exercises: number;
  minutes: number;
  href: string;
}

export interface OutlineChapter {
  /** The chapter heading's id on the page. */
  anchor: string;
  title: string;
  minutes: number;
  practice: PracticeNotebook[];
}

/**
 * The id an English heading has in another language's guide. The two guides of
 * a lesson carry the same headings in the same order (chapter-anchors.test.ts),
 * so the place in that order names the same heading in both.
 */
export function anchorIn(englishAnchor: string, english: Heading[], translated: Heading[]): string | undefined {
  const at = english.findIndex((h) => h.slug === englishAnchor);
  return at < 0 ? undefined : translated[at]?.slug;
}

const notebooksOf = (dirName: string) =>
  getManifestSections().find((s) => s.dirName === dirName)?.notebooks ?? [];

/** Each of a section's notebooks, by filename, with the id of the chapter it practises in `guide`. */
export function practiceIn(dirName: string, englishGuide: string, guide: string): Map<string, string> {
  const english = extractHeadings(englishGuide);
  const translated = guide === englishGuide ? english : extractHeadings(guide);
  return new Map(
    notebooksOf(dirName).map((nb) => {
      const heading = english.find((h) => h.text === nb.chapter);
      const anchor = heading && anchorIn(heading.slug, english, translated);
      if (!anchor) throw new Error(`${dirName}/${nb.filename}: no heading "${nb.chapter}" in the guide`);
      return [nb.filename, anchor];
    }),
  );
}

/** The lesson's outline in one language. `guide` is that language's text. */
export function lessonOutline(
  dirName: string,
  englishGuide: string,
  guide: string,
  chapters: ReadonlyArray<{ anchor: string; title: string; minutes: number }>,
): OutlineChapter[] {
  const practice = practiceIn(dirName, englishGuide, guide);
  return chapters.map((chapter) => ({
    anchor: chapter.anchor,
    title: chapter.title,
    minutes: chapter.minutes,
    practice: notebooksOf(dirName)
      .filter((nb) => practice.get(nb.filename) === chapter.anchor)
      .map((nb) => ({
        filename: nb.filename,
        title: nb.title,
        runnable: nb.runnable,
        exercises: nb.exercises,
        minutes: nb.minutes,
        href: notebookLinkHref(dirName, nb.filename, nb.runnable),
      })),
  }));
}
