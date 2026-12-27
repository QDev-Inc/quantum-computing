"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useLocale } from "@/i18n";
import { ChapterLocationContext } from "@/lib/chapter-location";
import { checkAnchorId, type ChapterCheck } from "@/lib/lesson-checks";
import { useCheckMarks } from "@/hooks/use-check-progress";
import { useSectionComplete } from "@/hooks/use-progress";
import { setSectionComplete } from "@/lib/progress-store";
import {
  arrivedByHistory,
  isWorthResuming,
  measurePosition,
  positionTop,
  readPosition,
  writePosition,
  type LessonPosition,
} from "@/lib/lesson-position";
import {
  firstUnread,
  noteChapterTotal,
  parseRead,
  readSnapshot,
  setChapterRead,
  subscribeRead,
} from "@/lib/chapter-store";
import type { OutlineChapter, PracticeNotebook } from "@/lib/lesson-outline";
import { NotebookAnchor } from "./notebook-anchor";

/**
 * A lesson as chapters.
 *
 * The guide arrives already split by `rehypeChapters`: one `<LessonChapter>`
 * per `##` heading. A closed chapter is one row on a hairline, the same row
 * the home page lists sections with. An open chapter shows its body under a
 * heading that stays pinned below the nav while the reader is inside it.
 *
 * One chapter is open to begin with: the first the reader has not finished, or
 * the one their link points into. "Continue" at the foot of a chapter marks it
 * read, closes it and opens the next one not read yet, so a 20,000 pixel page
 * reads as ten short ones. Nothing is animated; a chapter opens in place.
 *
 * The reader's place (the open chapters and the block at the top of the
 * reading area) is kept under `ql-pos:<lesson>`. A reload or the back button
 * returns them to it. A fresh visit starts as above and offers the place as a
 * "Resume" link under the lesson's title.
 *
 * The place is written only after the reader's own input (a wheel, a touch, a
 * key, a press, a chapter opened or closed), never because the page scrolled
 * by itself. While the "Resume" link is on offer nothing is written at all,
 * so looking around before using it cannot replace the place it points to.
 *
 * A closed body stays in the document under `hidden="until-found"`, so the
 * browser's find-in-page still reaches it (and opens it), a link into it can
 * be resolved, and a widget inside keeps its state when its chapter closes.
 */

/** The lesson's notebooks as a whole: how many, and about how long they take together. */
export interface NotebookTotals {
  count: number;
  minutes: number;
}

const NO_OUTLINE: OutlineChapter[] = [];
const NO_NOTEBOOKS: NotebookTotals = { count: 0, minutes: 0 };

/** The id of the notebook cards below the chapters, for the links to them. */
export const NOTEBOOKS_ANCHOR = "lesson-notebooks";

interface ChaptersApi {
  lesson: string;
  /** Every chapter's title, minutes and practice, in page order. Empty outside a lesson page. */
  outline: OutlineChapter[];
  notebooks: NotebookTotals;
  open: ReadonlySet<number>;
  read: ReadonlySet<number>;
  /** The learner has the whole lesson marked complete, whatever its chapters say. */
  complete: boolean;
  toggle: (index: number) => void;
  continueFrom: (index: number, total: number) => void;
  setAll: (total: number, isOpen: boolean) => void;
  reveal: (index: number) => void;
  /** The place a fresh visit can return to, or null. */
  resume: { index: number } | null;
  resumeNow: () => void;
}

const ChaptersContext = createContext<ChaptersApi | null>(null);

/** Null outside a lesson, so a consumer can render with or without chapters. */
export function useChapters(): ChaptersApi | null {
  return useContext(ChaptersContext);
}

const NO_ALIASES: Readonly<Record<string, string>> = {};

const chapterAnchor = (index: number) => `[data-chapter-index="${index}"]`;

/**
 * Whether a chapter's heading is pinned under the nav: its body has scrolled
 * up behind it. A heading still in its own place sits exactly on its body.
 */
function isPinned(index: number): boolean {
  const section = document.querySelector(chapterAnchor(index));
  const heading = section?.querySelector("[data-chapter-heading]");
  const body = section?.querySelector("[data-chapter-body]");
  if (!heading || !body) return false;
  return body.getBoundingClientRect().top < heading.getBoundingClientRect().bottom - 1;
}

/** How long a restored place is held while late content (math, widgets, fonts) moves the page. */
const SETTLE_MS = 2500;
const SAVE_DELAY_MS = 200;
const INPUT_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
/** What only a reader does. A scroll event alone is not one: the router and the browser scroll too. */
const READER_EVENTS = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

/**
 * Where "continue" goes from a chapter: the next one not read yet, or null when
 * every chapter after it is read. In a chapter that is itself read the reader is
 * going over the lesson again, so with nothing left ahead it is the one that
 * follows. Chapters skipped earlier are the "not read yet" link's to offer.
 */
function chapterAfter(index: number, total: number, read: ReadonlySet<number>): number | null {
  for (let i = index + 1; i < total; i++) if (!read.has(i)) return i;
  return read.has(index) && index + 1 < total ? index + 1 : null;
}

/** Put a chapter's heading at the top of the reading area. No smooth scroll: nothing slides. */
function scrollToChapter(index: number) {
  document.querySelector(chapterAnchor(index))?.scrollIntoView({ block: "start" });
}

export function ChaptersProvider({
  lesson,
  outline = NO_OUTLINE,
  notebooks = NO_NOTEBOOKS,
  aliases = NO_ALIASES,
  children,
}: {
  lesson: string;
  outline?: OutlineChapter[];
  notebooks?: NotebookTotals;
  /** The id each heading has in the lesson's other language, both ways. */
  aliases?: Readonly<Record<string, string>>;
  children: ReactNode;
}) {
  const snapshot = useSyncExternalStore(
    subscribeRead,
    () => readSnapshot(lesson),
    () => "",
  );
  const read = useMemo(() => parseRead(snapshot), [snapshot]);
  const complete = useSectionComplete(lesson);
  // The server and the first client render agree on chapter 0. The effect
  // below then moves a returning reader to where they left off.
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]));
  const pendingScroll = useRef<number | string | { arriveAt: string } | LessonPosition | null>(null);
  const [resume, setResume] = useState<{ index: number; position: LessonPosition } | null>(null);
  const openRef = useRef(open);
  const arrival = useRef<boolean | null>(null);
  // While a stored place is being put back, the scrolling is ours and is not saved.
  const holding = useRef<(() => void) | null>(null);
  const aliasRef = useRef(aliases);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Whether the reader has done anything on this visit. Until they have, the
  // place on record is the one they left, and it stays.
  const moved = useRef(false);
  // Whether the "Resume" link is on offer. While it is, the place it points
  // to is not overwritten.
  const offering = useRef(false);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    aliasRef.current = aliases;
  }, [aliases]);

  // A link carries the heading's id in the language it was copied in. The page
  // may be showing the other one: the reader's own language, or English for
  // the first render of a page that is about to become Spanish.
  const findTarget = useCallback((id: string): HTMLElement | null => {
    const found = document.getElementById(id);
    if (found) return found;
    const twin: unknown = aliasRef.current[id];
    return typeof twin === "string" ? document.getElementById(twin) : null;
  }, []);

  const saveNow = useCallback(() => {
    if (saveTimer.current !== null) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (holding.current || !moved.current || offering.current) return;
    const at = measurePosition();
    if (at) writePosition(lesson, { open: [...openRef.current], ...at });
  }, [lesson]);

  // The page scrolled or what is open changed: record the place shortly after.
  const touch = useCallback(() => {
    if (holding.current || !moved.current || offering.current || saveTimer.current !== null) return;
    saveTimer.current = setTimeout(saveNow, SAVE_DELAY_MS);
  }, [saveNow]);

  // The reader chose their own chapter: the offer is withdrawn, and from here
  // on their place is theirs to move.
  const choose = useCallback(() => {
    moved.current = true;
    offering.current = false;
    setResume(null);
  }, []);

  /**
   * Put the reader at a place, and keep them there while the page is still
   * laying itself out. The reader's first input ends the hold, and so does a
   * scroll that no input event announces: the scrollbar, find-in-page, a
   * script. Those move a page whose height has not changed since the place was
   * last applied. The top is left out, because the router scrolls there.
   */
  const hold = useCallback((place: () => void) => {
    holding.current?.();
    let y = 0;
    let height = 0;
    const apply = () => {
      place();
      y = window.scrollY;
      height = document.body.offsetHeight;
    };
    const onScroll = () => {
      const moved = Math.abs(window.scrollY - y) > 1 && window.scrollY > 0;
      if (moved && document.body.offsetHeight === height) release();
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(apply);
    const release = () => {
      observer?.disconnect();
      clearTimeout(timer);
      INPUT_EVENTS.forEach((type) => window.removeEventListener(type, release));
      window.removeEventListener("scroll", onScroll);
      holding.current = null;
    };
    const timer = setTimeout(release, SETTLE_MS);
    INPUT_EVENTS.forEach((type) => window.addEventListener(type, release, { passive: true }));
    holding.current = release;
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    observer?.observe(document.body);
  }, []);

  // Open the chapter that holds an element, then bring that element into view.
  const revealId = useCallback((id: string, alone = false): boolean => {
    const target = findTarget(id);
    const chapter = target?.closest<HTMLElement>("[data-chapter-index]");
    if (!target || !chapter) return false;
    const index = Number(chapter.dataset.chapterIndex);
    // A page reached by a link may still change language or grow under the
    // reader, so that place is held; one already on screen is settled.
    if (alone) pendingScroll.current = { arriveAt: id };
    else pendingScroll.current = target.id === chapter.getAttribute("aria-labelledby") ? index : target.id;
    // Arriving by a link opens that chapter alone; following one while reading
    // keeps the reader's other chapters as they were.
    setOpen((prev) => (alone ? new Set([index]) : new Set(prev).add(index)));
    return true;
  }, [findTarget]);

  useEffect(() => {
    const fromHash = (alone = false) => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      return id ? revealId(id, alone) : false;
    };
    const onHashChange = () => {
      if (fromHash()) choose();
    };
    const onReaderInput = () => {
      moved.current = true;
    };
    moved.current = false;
    offering.current = false;
    const total = document.querySelectorAll("[data-chapter-index]").length;
    noteChapterTotal(lesson, total);
    const stored = readPosition(lesson);
    const place = stored && stored.chapter < total ? stored : null;
    // Asked once per mount: the answer is used up by asking.
    arrival.current ??= arrivedByHistory();
    let start: Set<number> | null = null;
    if (place && arrival.current) {
      // Back, forward or reload: the reader returns to where they were.
      pendingScroll.current = place;
      start = new Set(place.open.filter((i) => i < total));
    } else if (!fromHash(true)) {
      const unread = firstUnread(parseRead(readSnapshot(lesson)), total);
      if (unread !== 0) start = new Set([unread]);
    }
    // Deliberate one-off syncs from storage the server cannot see.
    if (start) setOpen(start);
    if (place && !arrival.current && isWorthResuming(place)) {
      offering.current = true;
      setResume({ index: place.chapter, position: place });
    }
    // The browser's own restoring would land on a page whose chapters have
    // not reopened yet, so this page places the reader itself.
    window.history.scrollRestoration = "manual";
    READER_EVENTS.forEach((type) => window.addEventListener(type, onReaderInput, { passive: true, capture: true }));
    window.addEventListener("scroll", touch, { passive: true });
    window.addEventListener("pagehide", saveNow);
    // A link to the heading already in the address bar fires no hashchange,
    // so in-page links are handled on click as well.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href^="#"]');
      const id = link ? decodeURIComponent(link.getAttribute("href")!.slice(1)) : "";
      if (id && revealId(id)) choose();
    };
    window.addEventListener("hashchange", onHashChange);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      document.removeEventListener("click", onClick);
      READER_EVENTS.forEach((type) => window.removeEventListener(type, onReaderInput, { capture: true }));
      window.removeEventListener("scroll", touch);
      window.removeEventListener("pagehide", saveNow);
      // Every other page leaves restoring to the browser. The value found on
      // arrival is not put back: after a reload it is this page's own "manual",
      // and the back button would then land at the top of every page after.
      window.history.scrollRestoration = "auto";
      holding.current?.();
      if (saveTimer.current !== null) clearTimeout(saveTimer.current);
      saveTimer.current = null;
    };
  }, [lesson, revealId, touch, saveNow, hold, choose]);

  // Scroll after the chapter has opened, when its position is final.
  useEffect(() => {
    const target = pendingScroll.current;
    if (target === null) return;
    pendingScroll.current = null;
    if (typeof target === "number") scrollToChapter(target);
    else if (typeof target === "string") document.getElementById(target)?.scrollIntoView({ block: "start" });
    else if ("arriveAt" in target) {
      hold(() => {
        const heading = findTarget(target.arriveAt);
        const chapter = heading?.closest("[data-chapter-index]");
        const isChapter = heading?.id === chapter?.getAttribute("aria-labelledby");
        (isChapter ? chapter : heading)?.scrollIntoView({ block: "start" });
      });
    } else {
      hold(() => {
        const top = positionTop(target);
        if (top !== null && Math.abs(window.scrollY - top) > 1) window.scrollTo(0, top);
      });
    }
  }, [open, hold, findTarget]);

  const api = useMemo<ChaptersApi>(
    () => ({
      lesson,
      outline,
      notebooks,
      open,
      read,
      complete,
      toggle(index) {
        // Closing a chapter from its pinned heading takes thousands of pixels
        // out from under the reader, so the page follows the row it became.
        if (open.has(index) && isPinned(index)) pendingScroll.current = index;
        choose();
        touch();
        setOpen((prev) => {
          const next = new Set(prev);
          if (next.has(index)) next.delete(index);
          else next.add(index);
          return next;
        });
      },
      continueFrom(index, total) {
        // Where the button said it goes, worked out before this mark is made.
        const next = chapterAfter(index, total, read);
        setChapterRead(lesson, index, true);
        // Reading the last unread chapter finishes the section. The learner
        // can still clear the mark with the section's own control.
        const done = parseRead(readSnapshot(lesson));
        if (Array.from({ length: total }, (_, i) => i).every((i) => done.has(i))) {
          setSectionComplete(lesson, true);
        }
        choose();
        touch();
        // With nothing left ahead the reader stays at this chapter's row, now
        // marked read, with the notebooks below.
        pendingScroll.current = next ?? index;
        setOpen((prev) => {
          const now = new Set(prev);
          now.delete(index);
          if (next !== null) now.add(next);
          return now;
        });
      },
      setAll(total, isOpen) {
        choose();
        touch();
        setOpen(isOpen ? new Set(Array.from({ length: total }, (_, i) => i)) : new Set());
      },
      reveal(index) {
        setOpen((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
      },
      resume: resume && { index: resume.index },
      resumeNow() {
        if (!resume) return;
        const total = document.querySelectorAll("[data-chapter-index]").length;
        pendingScroll.current = resume.position;
        // The link is about to leave the page. Focus goes to the chapter the
        // reader is being taken to, so the next Tab starts from there and a
        // screen reader says where they are. The page is placed by the hold.
        document
          .querySelector<HTMLElement>(`${chapterAnchor(resume.index)} [data-chapter-heading] button`)
          ?.focus({ preventScroll: true });
        offering.current = false;
        setOpen(new Set(resume.position.open.filter((i) => i < total)).add(resume.index));
        setResume(null);
      },
    }),
    [lesson, outline, notebooks, open, read, complete, resume, touch, choose],
  );

  return <ChaptersContext.Provider value={api}>{children}</ChaptersContext.Provider>;
}

/** Read is a filled square, unread a hollow one: a form, since there is one ink. */
function ReadMark({ isRead }: { isRead: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-read={isRead}
      className={`inline-block size-2 shrink-0 border border-(--text-primary) ${
        isRead ? "bg-(--text-primary)" : "bg-transparent"
      }`}
    />
  );
}

/** Minutes of chapters not read yet, from one chapter on. */
function minutesLeft(outline: OutlineChapter[], read: ReadonlySet<number>, from = 0): number {
  return outline.reduce((sum, c, i) => (i < from || read.has(i) ? sum : sum + c.minutes), 0);
}

/** "about 45 min", or "about 3 h" once a figure in minutes stops being easy to picture. */
function useAboutTime(): (minutes: number) => string {
  const { t } = useLocale();
  return (minutes) =>
    minutes < 120
      ? t("lesson.aboutMinutes", { count: minutes })
      : t("lesson.aboutHours", { count: Math.round(minutes / 60) });
}

/**
 * How far through the lesson the reader is, as a line along the foot of the
 * header: its width is chapters read out of chapters. It used to measure how
 * far the page had scrolled, which said little on a page whose height changes
 * with every chapter opened or closed.
 */
export function LessonRail({ total }: { total: number }) {
  const chapters = useChapters();
  if (!chapters || total === 0) return null;
  const done = [...chapters.read].filter((i) => i < total).length;
  return (
    <div
      aria-hidden="true"
      data-lesson-rail={`${done}/${total}`}
      className="fixed left-0 top-[calc(var(--site-nav-h)-1px)] z-50 h-px bg-(--text-primary) print:hidden"
      style={{ width: `${(100 * done) / total}%` }}
    />
  );
}

/**
 * Under the lesson's title: about how long the lesson takes, which becomes how
 * long is left once a chapter has been read, and how many notebooks it has.
 * The minutes are the chapters' own estimates added up, so they cover the text
 * and its widgets and not the notebooks, except that an applied task's own
 * time covers its notebook exercise. A lesson marked complete has nothing
 * left to do, even where its chapters were never marked one by one.
 */
export function LessonLength() {
  const { t } = useLocale();
  const chapters = useChapters();
  if (!chapters || chapters.outline.length === 0) return null;
  const { outline, read, complete, notebooks } = chapters;
  const total = minutesLeft(outline, new Set());
  const left = minutesLeft(outline, read);
  return (
    <p data-lesson-length className="not-prose mt-4 text-sm text-(--text-secondary) tabular-nums">
      {left === 0
        ? t("lesson.lengthDone", { count: outline.length })
        : complete
          ? t("lesson.lengthComplete", { count: total })
          : left < total
            ? t("lesson.lengthLeft", { count: left })
            : t("lesson.lengthTotal", { count: total })}
      {notebooks.count > 0 && (
        <>
          {" · "}
          <a
            href={`#${NOTEBOOKS_ANCHOR}`}
            className="text-(--text-secondary) underline underline-offset-2 hover:text-(--text-primary) interactive focus-ring"
          >
            {t("lesson.lengthNotebooks", { count: notebooks.count }, notebooks.count)}
          </a>
        </>
      )}
    </p>
  );
}

/**
 * Beside "Mark as complete": how many chapters have no read mark yet, as a link
 * to the first of them. The control stays usable either way; a learner who
 * knows the material can finish a lesson without opening every chapter, and
 * once they have, the link goes: the lesson is finished.
 */
export function ChaptersUnread() {
  const { t } = useLocale();
  const chapters = useChapters();
  if (!chapters || chapters.complete) return null;
  const unread = chapters.outline.flatMap((c, i) => (chapters.read.has(i) ? [] : [c]));
  if (unread.length === 0) return null;
  return (
    <a
      data-chapters-unread
      href={`#${unread[0].anchor}`}
      className="text-sm text-(--text-secondary) underline underline-offset-2 hover:text-(--text-primary) interactive focus-ring"
    >
      {t("lesson.chaptersUnread", { count: unread.length }, unread.length)}
    </a>
  );
}

/**
 * The notebooks that practise a chapter, at its foot: the link opens the
 * notebook the way its card does, with how many exercises it has and about how
 * long it takes. Which chapter a notebook belongs to is in the content manifest.
 */
function ChapterPractice({ notebooks }: { notebooks: PracticeNotebook[] }) {
  const { t } = useLocale();
  const about = useAboutTime();
  return (
    <div data-chapter-practice className="not-prose mt-10 border-t border-(--border-hairline) pt-4">
      <p className="mono-label">{t("lesson.practice")}</p>
      <ul role="list" className="m-0 mt-2 flex list-none flex-col gap-3 p-0">
        {notebooks.map((nb) => (
          <li key={nb.filename} className="m-0 p-0 text-sm">
            <NotebookAnchor
              href={nb.href}
              run={nb.runnable}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-(--text-primary) underline underline-offset-4 interactive focus-ring"
            >
              <span lang="en">{nb.title}</span>
            </NotebookAnchor>
            <span className="mt-1 block text-(--text-secondary) tabular-nums">
              {[
                t("lesson.exerciseCount", { count: nb.exercises }, nb.exercises),
                about(nb.minutes),
                nb.runnable ? null : t("lesson.practiceLocal"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "Resume: 04 <title>", for a reader back on a fresh visit. A plain text link
 * under the lesson's title, where a returning reader lands on any screen. It
 * opens the chapters they had open and puts them at their line, in place.
 * Renders nothing outside a lesson, or when there is no place to offer.
 *
 * The title is read from the chapter's own heading, and read again when that
 * heading changes, so it follows the page into the reader's language.
 */
export function LessonResume() {
  const { t } = useLocale();
  const chapters = useChapters();
  const index = chapters?.resume?.index ?? null;
  const [title, setTitle] = useState("");
  useEffect(() => {
    if (index === null) return;
    const heading = document.querySelector(`${chapterAnchor(index)} [data-chapter-title]`);
    if (!heading) return;
    const read = () => setTitle(heading.textContent ?? "");
    read();
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(read);
    observer.observe(heading, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [index]);
  if (!chapters || index === null) return null;
  return (
    <p className="not-prose mt-4">
      <button type="button" data-chapter-resume className="text-action focus-ring text-left leading-snug" onClick={chapters.resumeNow}>
        {t("lesson.resume", { n: String(index + 1).padStart(2, "0"), title })}
      </button>
    </p>
  );
}

/**
 * A chapter's checks at its foot: one square each, filled once the check has
 * been tried, hollow until then, and the count in words. A hollow square is a
 * link to its widget. "Tried" is defined in lib/check-progress: an answer was
 * graded, right or wrong. Reading the chapter, opening a hint or showing an
 * answer fills nothing.
 */
function ChapterChecks({ checks, marks }: { checks: ChapterCheck[]; marks: string }) {
  const { t } = useLocale();
  const tried = checks.filter((_, i) => marks[i] === "t" || marks[i] === "r").length;
  return (
    <div data-chapter-checks className="not-prose mt-10 flex flex-wrap items-center gap-x-4 gap-y-2">
      <ul role="list" className="m-0 flex list-none flex-wrap p-0">
        {checks.map((check, i) => {
          const isTried = marks[i] === "t" || marks[i] === "r";
          const square = (
            <span
              aria-hidden="true"
              className={`inline-block size-2 border border-(--text-primary) ${
                isTried ? "bg-(--text-primary)" : "bg-transparent"
              }`}
            />
          );
          return (
            <li key={check.id} data-check={check.id} data-tried={isTried} className="m-0 p-0">
              {isTried ? (
                <span className="inline-flex size-6 items-center justify-center">
                  {square}
                  <span className="sr-only">{t("lesson.checkTried", { n: i + 1 })}</span>
                </span>
              ) : (
                <a
                  href={`#${checkAnchorId(check.anchor)}`}
                  className="inline-flex size-6 items-center justify-center rounded-control hover:bg-(--surface-accent-subtle) interactive focus-ring"
                >
                  {square}
                  <span className="sr-only">{t("lesson.checkUntried", { n: i + 1 })}</span>
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <span className="mono-label tabular-nums" data-checks-tried>
        {t("lesson.checksTried", { tried, count: checks.length }, checks.length)}
      </span>
    </div>
  );
}

function Chevron({ isOpen }: { isOpen: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 text-(--text-secondary)" fill="none" stroke="currentColor" strokeWidth="1.25">
      <path d={isOpen ? "M3 10.5 8 5.5l5 5" : "M3 5.5l5 5 5-5"} />
    </svg>
  );
}

export interface LessonChapterProps {
  /** The heading this chapter was made from: `##`, or `###` inside a long section. */
  level?: 2 | 3;
  index: number;
  total: number;
  minutes: number;
  widgets: number;
  /** How many notebooks the chapter links. The Hands-On chapter links them all. */
  notebooks?: number;
  /** The chapter's checks (review cards), from `rehypeChapters`. */
  checks?: ChapterCheck[];
  /** The heading's id, the one the table of contents links to. */
  slug: string;
  /** The heading's own rendered children. */
  title: ReactNode;
  children: ReactNode;
}

const NO_CHECKS: ChapterCheck[] = [];

export function LessonChapter({
  level = 2,
  index,
  total,
  minutes,
  widgets,
  notebooks = 0,
  checks = NO_CHECKS,
  slug,
  title,
  children,
}: LessonChapterProps) {
  const { t } = useLocale();
  const chapters = useChapters();
  const about = useAboutTime();
  const checkIds = useMemo(() => checks.map((c) => c.id), [checks]);
  const marks = useCheckMarks(checkIds);
  // Until storage can be read every check counts as untried.
  const untried = checks.length - [...marks].filter((m) => m !== "-").length;
  const body = useRef<HTMLDivElement>(null);
  // The heading's box, which sticks, and the row drawn in it. While pinned on
  // a small screen the row is one line and the box keeps its height.
  const head = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  // The row's height, for anything in the chapter that is jumped to (a check,
  // from its square): it must land below the heading, and a long title wraps
  // to two or three lines until it is pinned.
  useEffect(() => {
    const el = row.current;
    const section = el?.closest<HTMLElement>("[data-chapter-index]");
    if (!el || !section || typeof ResizeObserver === "undefined") return;
    const measure = () => section.style.setProperty("--chapter-head-h", `${el.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // What a review card inside this chapter records as the place it was met.
  const titleRef = useRef<HTMLSpanElement>(null);
  const location = useMemo(() => ({ slug, title: titleRef }), [slug]);
  // Outside a provider (a test, a preview) a chapter is simply open.
  const isOpen = chapters ? chapters.open.has(index) : true;
  const isRead = chapters ? chapters.read.has(index) : false;
  const outline = chapters?.outline ?? NO_OUTLINE;
  const next = chapters ? chapterAfter(index, total, chapters.read) : null;
  const nextTitle = next === null ? undefined : outline[next]?.title;
  const practice = outline[index]?.practice ?? [];
  // What is still to read further down. A finished lesson has nothing left.
  const after = chapters && !chapters.complete ? minutesLeft(outline, chapters.read, index + 1) : 0;
  const bodyId = `${slug}-body`;
  const Heading = level === 3 ? "h3" : "h2";

  // Mark the heading while it is pinned (globals.css folds it to one line on a
  // small screen). The box's height is fixed first, so the fold takes nothing
  // out of the page above the reader. Set on the element, not in state: this
  // runs on scroll, and React never writes either attribute.
  useEffect(() => {
    const el = head.current;
    if (!el || !isOpen) return;
    const release = () => {
      el.removeAttribute("data-pinned");
      el.style.height = "";
    };
    const update = () => {
      const pinned = isPinned(index);
      if (pinned === el.hasAttribute("data-pinned")) return;
      if (!pinned) return release();
      el.style.height = `${el.getBoundingClientRect().height}px`;
      el.setAttribute("data-pinned", "");
    };
    // A new width wraps the title differently: measure it again.
    const remeasure = () => {
      release();
      update();
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", remeasure);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", remeasure);
      release();
    };
  }, [index, isOpen]);

  // Find-in-page reached into a closed chapter: the browser fires beforematch
  // on the hidden body, and the chapter opens around the match.
  useEffect(() => {
    const el = body.current;
    if (!el || !chapters) return;
    const onMatch = () => chapters.reveal(index);
    el.addEventListener("beforematch", onMatch);
    return () => el.removeEventListener("beforematch", onMatch);
  }, [chapters, index]);

  // React renders `hidden` as a bare attribute, which hides the body from
  // find-in-page as well. "until-found" keeps it searchable, so it is set here.
  // The server marks a closed body with data-closed instead (see the body);
  // once hydrated, the same effect owns both attributes.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    if (isOpen) el.removeAttribute("hidden");
    else {
      el.setAttribute("hidden", "until-found");
      el.removeAttribute("data-closed");
    }
  }, [isOpen]);

  // The Hands-On chapter is a minute of reading that stands for all the
  // notebooks, so its row says how many there are and how long they take.
  const listsNotebooks = notebooks > 1;
  const allNotebooks = listsNotebooks && chapters?.notebooks.count === notebooks ? chapters.notebooks : null;
  const meta = [
    listsNotebooks
      ? t("lesson.notebookCount", { count: notebooks }, notebooks)
      : t("lesson.chapterMinutes", { count: minutes }, minutes),
    allNotebooks ? about(allNotebooks.minutes) : null,
    widgets > 0 ? t("lesson.chapterInteractive", { count: widgets }, widgets) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      data-chapter-index={index}
      data-open={isOpen}
      aria-labelledby={slug}
      // A chapter lands with its heading right under the nav. The root's
      // scroll-padding clears the nav and 1.5rem more; this takes the 1.5rem back.
      className="-scroll-mt-6"
    >
      {index === 0 && chapters && (
        <div className="not-prose mt-12 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 pb-3">
          <p className="mono-label tabular-nums" data-chapters-read>
            {t("lesson.chaptersRead", { read: chapters.read.size, total })}
          </p>
          <p className="flex gap-6">
            <button type="button" className="text-action focus-ring" onClick={() => chapters.setAll(total, true)}>
              {t("lesson.expandAll")}
            </button>
            <button type="button" className="text-action focus-ring" onClick={() => chapters.setAll(total, false)}>
              {t("lesson.collapseAll")}
            </button>
          </p>
        </div>
      )}

      <div
        ref={head}
        data-chapter-heading
        className={`not-prose ${isOpen ? "sticky top-(--site-nav-h) z-10" : ""}`}
      >
        <div
          ref={row}
          data-chapter-row
          className={`border-t border-(--border-hairline) ${isOpen ? "border-b bg-(--bg-canvas)" : ""}`}
        >
          <Heading id={slug} className="m-0">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={bodyId}
              onClick={() => chapters?.toggle(index)}
              className="grid w-full grid-cols-[3ch_minmax(0,1fr)_auto] items-baseline gap-x-4 py-4 text-left sm:grid-cols-[3ch_minmax(0,1fr)_auto_auto] md:gap-x-6 hover:bg-(--surface-accent-subtle) interactive focus-ring"
            >
              <span aria-hidden="true" className="mono-label tabular-nums">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span
                ref={titleRef}
                data-chapter-title
                className="font-display text-xl font-medium text-(--text-primary) text-balance"
              >
                {title}
              </span>
              {/* Under the title on a phone, beside it from sm. */}
              <span
                data-chapter-meta
                className="mono-label col-start-2 row-start-2 mt-1 tabular-nums sm:col-start-3 sm:row-start-1 sm:mt-0 sm:self-center"
              >
                {meta}
              </span>
              <span className="col-start-3 row-start-1 flex items-center gap-3 self-center sm:col-start-4 sm:-ml-1 md:-ml-3">
                <ReadMark isRead={isRead} />
                <span className="sr-only">{isRead ? t("lesson.chapterRead") : t("lesson.chapterUnread")}</span>
                <Chevron isOpen={isOpen} />
              </span>
            </button>
          </Heading>
        </div>
      </div>

      <div
        ref={body}
        id={bodyId}
        data-chapter-body
        // A closed body is marked, not hidden, in the static page: globals.css
        // hides [data-closed] on screen, so the exported HTML still holds every
        // chapter as ordinary content for a reader that runs no script (and
        // for Readability, which drops `hidden` and "hidden"-named classes).
        // The effect below swaps the mark for hidden="until-found".
        data-closed={isOpen ? undefined : ""}
        className="print:block"
      >
        {/* The spacing lives on an inner box: a body hidden "until-found" keeps
            its own padding, which left a gap under every closed chapter. */}
        <div className="pt-2 pb-10">
        <ChapterLocationContext.Provider value={location}>{children}</ChapterLocationContext.Provider>
        {chapters && checks.length > 0 && <ChapterChecks checks={checks} marks={marks} />}
        {practice.length > 0 && <ChapterPractice notebooks={practice} />}
        {chapters && (
          <div
            className={`not-prose flex flex-wrap items-center gap-x-6 gap-y-3 ${
              checks.length > 0 && practice.length === 0 ? "mt-4" : "mt-10"
            }`}
          >
            <button
              type="button"
              data-chapter-continue
              onClick={() => chapters.continueFrom(index, total)}
              className="rounded-xs bg-(--accent) px-4 py-2.5 text-left text-sm font-medium text-(--text-on-accent) hover:bg-(--accent-hover) interactive focus-ring"
            >
              {/* With checks left untried the label names only the record it
                  makes: "read". It still moves on, to the chapter it names; the
                  hollow squares above are the way back to what was skipped. A
                  chapter already read has no mark left to make. */}
              {nextTitle !== undefined
                ? t(isRead ? "lesson.goOnTo" : untried > 0 ? "lesson.finishThen" : "lesson.continueTo", {
                    title: nextTitle,
                  })
                : next === null || untried > 0
                  ? t("lesson.finishChapter")
                  : t("lesson.continueChapter")}
            </button>
            <span className="mono-label tabular-nums">
              {t("lesson.chapterOf", { n: index + 1, total })}
              {after > 0 && ` · ${t("lesson.minutesAfter", { count: after })}`}
            </span>
          </div>
        )}
        </div>
      </div>
    </section>
  );
}
