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
import { setSectionComplete } from "@/lib/progress-store";
import {
  firstUnread,
  noteChapterTotal,
  parseRead,
  readSnapshot,
  setChapterRead,
  subscribeRead,
} from "@/lib/chapter-store";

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
 * read, closes it and opens the next, so a 20,000 pixel page reads as ten
 * short ones. Nothing is animated; a chapter opens in place.
 *
 * A closed body stays in the document under `hidden="until-found"`, so the
 * browser's find-in-page still reaches it (and opens it), a link into it can
 * be resolved, and a widget inside keeps its state when its chapter closes.
 */

interface ChaptersApi {
  lesson: string;
  open: ReadonlySet<number>;
  read: ReadonlySet<number>;
  toggle: (index: number) => void;
  continueFrom: (index: number, total: number) => void;
  setAll: (total: number, isOpen: boolean) => void;
  reveal: (index: number) => void;
}

const ChaptersContext = createContext<ChaptersApi | null>(null);

/** Null outside a lesson, so a consumer can render with or without chapters. */
export function useChapters(): ChaptersApi | null {
  return useContext(ChaptersContext);
}

const chapterAnchor = (index: number) => `[data-chapter-index="${index}"]`;

/** Put a chapter's heading at the top of the reading area. No smooth scroll: nothing slides. */
function scrollToChapter(index: number) {
  document.querySelector(chapterAnchor(index))?.scrollIntoView({ block: "start" });
}

export function ChaptersProvider({ lesson, children }: { lesson: string; children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeRead,
    () => readSnapshot(lesson),
    () => "",
  );
  const read = useMemo(() => parseRead(snapshot), [snapshot]);
  // The server and the first client render agree on chapter 0. The effect
  // below then moves a returning reader to where they left off.
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]));
  const pendingScroll = useRef<number | string | null>(null);

  // Open the chapter that holds an element, then bring that element into view.
  const revealId = useCallback((id: string, alone = false): boolean => {
    const target = document.getElementById(id);
    const chapter = target?.closest<HTMLElement>("[data-chapter-index]");
    if (!target || !chapter) return false;
    const index = Number(chapter.dataset.chapterIndex);
    pendingScroll.current = target.id === chapter.getAttribute("aria-labelledby") ? index : id;
    // Arriving by a link opens that chapter alone; following one while reading
    // keeps the reader's other chapters as they were.
    setOpen((prev) => (alone ? new Set([index]) : new Set(prev).add(index)));
    return true;
  }, []);

  useEffect(() => {
    const fromHash = (alone = false) => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      return id ? revealId(id, alone) : false;
    };
    const onHashChange = () => void fromHash();
    const total = document.querySelectorAll("[data-chapter-index]").length;
    noteChapterTotal(lesson, total);
    if (!fromHash(true)) {
      const start = firstUnread(parseRead(readSnapshot(lesson)), total);
      // A deliberate one-off sync from storage the server cannot see.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (start !== 0) setOpen(new Set([start]));
    }
    // A link to the heading already in the address bar fires no hashchange,
    // so in-page links are handled on click as well.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href^="#"]');
      const id = link ? decodeURIComponent(link.getAttribute("href")!.slice(1)) : "";
      if (id) revealId(id);
    };
    window.addEventListener("hashchange", onHashChange);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      document.removeEventListener("click", onClick);
    };
  }, [lesson, revealId]);

  // Scroll after the chapter has opened, when its position is final.
  useEffect(() => {
    const target = pendingScroll.current;
    if (target === null) return;
    pendingScroll.current = null;
    if (typeof target === "number") scrollToChapter(target);
    else document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, [open]);

  const api = useMemo<ChaptersApi>(
    () => ({
      lesson,
      open,
      read,
      toggle(index) {
        setOpen((prev) => {
          const next = new Set(prev);
          if (next.has(index)) next.delete(index);
          else next.add(index);
          return next;
        });
      },
      continueFrom(index, total) {
        setChapterRead(lesson, index, true);
        // Reading the last unread chapter finishes the section. The learner
        // can still clear the mark with the section's own control.
        const done = parseRead(readSnapshot(lesson));
        if (Array.from({ length: total }, (_, i) => i).every((i) => done.has(i))) {
          setSectionComplete(lesson, true);
        }
        const nextIndex = index + 1;
        pendingScroll.current = nextIndex < total ? nextIndex : index;
        setOpen((prev) => {
          const next = new Set(prev);
          next.delete(index);
          if (nextIndex < total) next.add(nextIndex);
          return next;
        });
      },
      setAll(total, isOpen) {
        setOpen(isOpen ? new Set(Array.from({ length: total }, (_, i) => i)) : new Set());
      },
      reveal(index) {
        setOpen((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
      },
    }),
    [lesson, open, read],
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
  /** The heading's id, the one the table of contents links to. */
  slug: string;
  /** The heading's own rendered children. */
  title: ReactNode;
  /** The next chapter's title as plain text, for the continue button. */
  children: ReactNode;
}

export function LessonChapter({ level = 2, index, total, minutes, widgets, slug, title, children }: LessonChapterProps) {
  const { t } = useLocale();
  const chapters = useChapters();
  const body = useRef<HTMLDivElement>(null);
  // What a review card inside this chapter records as the place it was met.
  const titleRef = useRef<HTMLSpanElement>(null);
  const location = useMemo(() => ({ slug, title: titleRef }), [slug]);
  // Outside a provider (a test, a preview) a chapter is simply open.
  const isOpen = chapters ? chapters.open.has(index) : true;
  const isRead = chapters ? chapters.read.has(index) : false;
  const isLast = index === total - 1;
  const bodyId = `${slug}-body`;
  const Heading = level === 3 ? "h3" : "h2";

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
  useEffect(() => {
    const el = body.current;
    if (el && !isOpen) el.setAttribute("hidden", "until-found");
  }, [isOpen]);

  const meta = [
    t("lesson.chapterMinutes", { count: minutes }, minutes),
    widgets > 0 ? t("lesson.chapterInteractive", { count: widgets }, widgets) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      data-chapter-index={index}
      data-open={isOpen}
      aria-labelledby={slug}
      className="scroll-mt-(--site-nav-h)"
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
        className={`not-prose border-t border-(--border-hairline) ${
          isOpen ? "sticky top-(--site-nav-h) z-10 border-b bg-(--bg-canvas)" : ""
        }`}
      >
        <Heading id={slug} className="m-0">
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={bodyId}
            onClick={() => chapters?.toggle(index)}
            className="grid w-full grid-cols-[3ch_minmax(0,1fr)_auto] items-baseline gap-x-4 py-4 text-left md:gap-x-6 hover:bg-(--surface-accent-subtle) interactive focus-ring"
          >
            <span aria-hidden="true" className="mono-label tabular-nums">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span
              ref={titleRef}
              className="font-display text-xl font-medium text-(--text-primary) text-balance"
            >
              {title}
            </span>
            <span className="flex items-center gap-3 self-center">
              <span className="mono-label hidden tabular-nums sm:inline">{meta}</span>
              <ReadMark isRead={isRead} />
              <span className="sr-only">{isRead ? t("lesson.chapterRead") : t("lesson.chapterUnread")}</span>
              <Chevron isOpen={isOpen} />
            </span>
          </button>
        </Heading>
      </div>

      <div
        ref={body}
        id={bodyId}
        data-chapter-body
        hidden={!isOpen}
        className="print:block"
      >
        {/* The spacing lives on an inner box: a body hidden "until-found" keeps
            its own padding, which left a gap under every closed chapter. */}
        <div className="pt-2 pb-10">
        <ChapterLocationContext.Provider value={location}>{children}</ChapterLocationContext.Provider>
        {chapters && (
          <div className="not-prose mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button
              type="button"
              data-chapter-continue
              onClick={() => chapters.continueFrom(index, total)}
              className="rounded-xs bg-(--accent) px-4 py-2.5 text-sm font-medium text-(--text-on-accent) hover:bg-(--accent-hover) interactive focus-ring"
            >
              {isLast ? t("lesson.finishChapter") : t("lesson.continueChapter")}
            </button>
            <span className="mono-label tabular-nums">
              {t("lesson.chapterOf", { n: index + 1, total })}
            </span>
          </div>
        )}
        </div>
      </div>
    </section>
  );
}
