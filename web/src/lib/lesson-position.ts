/**
 * Where in a lesson this reader was, on this device.
 *
 * `ql-read:<lesson>` records which chapters are finished. This records the
 * place inside them: which chapters were open, and the block that sat at the
 * top of the reading area with how far the reader was into it. A reload or the
 * back button puts the reader back there; a fresh visit offers it as a link.
 *
 * Kept OUTSIDE `qc:*`, like the rest of chapter-store: it is a bookmark for
 * one browser and does not sync. A block is named by its chapter and its place
 * among that chapter's blocks, so the record holds across a language switch.
 * In storage a chapter goes by the number it was first stored under, as in
 * chapter-store (chapter-order.ts); in the code it is a place on the page.
 */

import { chapterPosition, chapterPositions, storedChapter } from "./chapter-order";

const KEY_PREFIX = "ql-pos:";
const memory = new Map<string, string>();

export interface LessonPosition {
  /** Chapters that were open, by index. */
  open: number[];
  /** The chapter at the top of the reading area. */
  chapter: number;
  /** That chapter's block at the top of the reading area, or -1 for the chapter's own row. */
  block: number;
  /**
   * The part of that block at the reading line, where the block marks its
   * parts with `data-place` (a quiz's questions). What is above it can be a
   * different height on the next visit, when the answers are no longer shown.
   */
  part?: number;
  /** Pixels from the top of that part, block or row down to the reading line. */
  offset: number;
}

const MAX_CHAPTERS = 500;
const MAX_BLOCKS = 5000;
const MIN_OFFSET = -5000;
const MAX_OFFSET = 200_000;

const isIndex = (n: unknown, max: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= 0 && n < max;

/** A stored record, or null for anything that is not exactly one. */
export function parsePosition(raw: string | null | undefined): LessonPosition | null {
  if (!raw || raw.length > 4000) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const p = parsed as Record<string, unknown>;
  if (!Array.isArray(p.open) || p.open.length > MAX_CHAPTERS) return null;
  if (!p.open.every((n) => isIndex(n, MAX_CHAPTERS))) return null;
  if (!isIndex(p.chapter, MAX_CHAPTERS)) return null;
  if (p.block !== -1 && !isIndex(p.block, MAX_BLOCKS)) return null;
  if (typeof p.offset !== "number" || !Number.isFinite(p.offset)) return null;
  if (p.part !== undefined && !isIndex(p.part, MAX_BLOCKS)) return null;
  if (p.offset < MIN_OFFSET || p.offset > MAX_OFFSET) return null;
  return {
    open: [...new Set(p.open as number[])].sort((a, b) => a - b),
    chapter: p.chapter,
    block: p.block as number,
    ...(p.part === undefined ? {} : { part: p.part }),
    offset: Math.round(p.offset),
  };
}

export function readPosition(lesson: string): LessonPosition | null {
  let raw: string | null | undefined;
  try {
    raw = localStorage.getItem(`${KEY_PREFIX}${lesson}`);
  } catch {
    raw = memory.get(lesson);
  }
  const stored = parsePosition(raw);
  if (!stored) return null;
  const chapter = chapterPosition(lesson, stored.chapter);
  // The chapter they were in is no longer part of the lesson: no place to offer.
  if (chapter === null) return null;
  return { ...stored, open: chapterPositions(lesson, stored.open), chapter };
}

export function writePosition(lesson: string, position: LessonPosition): void {
  const raw = JSON.stringify({
    open: position.open.map((n) => storedChapter(lesson, n)).sort((a, b) => a - b),
    chapter: storedChapter(lesson, position.chapter),
    block: position.block,
    part: position.part,
    offset: Math.round(Math.min(MAX_OFFSET, Math.max(MIN_OFFSET, position.offset))),
  });
  try {
    localStorage.setItem(`${KEY_PREFIX}${lesson}`, raw);
  } catch {
    memory.set(lesson, raw);
  }
}

/**
 * Whether a stored place is worth offering: the reader had gone past the
 * first block of the first chapter. Anything less is where a fresh visit
 * starts anyway.
 */
export function isWorthResuming(position: LessonPosition): boolean {
  return position.chapter > 0 || position.block > 0;
}

// --- Measuring and restoring, against the rendered lesson -------------------

const sections = (root: ParentNode) =>
  Array.from(root.querySelectorAll<HTMLElement>("[data-chapter-index]"));

/** A chapter's blocks: the children of the box inside its body. */
function blocksOf(section: HTMLElement): HTMLElement[] {
  const box = section.querySelector<HTMLElement>("[data-chapter-body] > div");
  return box ? (Array.from(box.children) as HTMLElement[]) : [];
}

const partsOf = (block: HTMLElement) => Array.from(block.querySelectorAll<HTMLElement>("[data-place]"));

/**
 * The reading line: the bottom edge of the site header, in viewport pixels
 * (`--site-nav-h`, which globals.css sets in px for each width).
 */
export function readingLine(): number {
  const height = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--site-nav-h"));
  return Number.isFinite(height) ? height : 0;
}

/** What sits at the reading line right now, or null where there are no chapters. */
export function measurePosition(
  root: ParentNode = document,
  line: number = readingLine(),
): Omit<LessonPosition, "open"> | null {
  const all = sections(root);
  if (all.length === 0) return null;
  // The first chapter that reaches below the line holds it; past the last
  // chapter, the last one does.
  const section = all.find((s) => s.getBoundingClientRect().bottom > line) ?? all[all.length - 1];
  const chapter = Number(section.dataset.chapterIndex);
  if (section.dataset.open === "true") {
    const blocks = blocksOf(section);
    for (let i = 0; i < blocks.length && i < MAX_BLOCKS; i++) {
      const rect = blocks[i].getBoundingClientRect();
      if (rect.height > 0 && rect.bottom > line) {
        // Above the first block is still the chapter's own row.
        if (rect.top > line && i === 0) break;
        const tops = partsOf(blocks[i]).map((p) => p.getBoundingClientRect().top);
        const part = tops.filter((top) => top <= line).length - 1;
        if (part >= 0) return { chapter, block: i, part, offset: line - tops[part] };
        return { chapter, block: i, offset: line - rect.top };
      }
    }
  }
  return { chapter, block: -1, offset: line - section.getBoundingClientRect().top };
}

/**
 * The page offset that puts a stored place back at the reading line, or null
 * when its chapter is not in this lesson. A block that is no longer there
 * falls back to the top of its chapter, and a part to the top of its block (a
 * widget that has not mounted yet has no parts). A block that has something to
 * show first, marked `data-place-first`, is returned to at its top.
 */
export function positionTop(
  position: Pick<LessonPosition, "chapter" | "block" | "part" | "offset">,
  root: ParentNode = document,
  line: number = readingLine(),
): number | null {
  const section = sections(root).find((s) => Number(s.dataset.chapterIndex) === position.chapter);
  if (!section) return null;
  const block = position.block >= 0 ? blocksOf(section)[position.block] : undefined;
  const visible = block && block.getBoundingClientRect().height > 0;
  const known = visible || position.block === -1;
  let target = visible ? block : section;
  let offset = known ? position.offset : 0;
  if (visible && position.part !== undefined) {
    const part = block.querySelector("[data-place-first]") ? undefined : partsOf(block)[position.part];
    if (part) target = part;
    else offset = 0;
  }
  return Math.max(0, window.scrollY + target.getBoundingClientRect().top - line + offset);
}

// --- How the reader arrived -------------------------------------------------

/**
 * A reload and the back or forward button return a reader to a page they were
 * on, so their place is restored. A link or a typed address is a fresh visit.
 *
 * The browser reports the first for the document's own load. Inside the app,
 * moving through history fires `popstate` and following a link starts with a
 * click, so the last of the two to happen says which this was.
 */
let documentLoadUsed = false;
let cameByHistory = false;

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    cameByHistory = true;
  });
  window.addEventListener(
    "click",
    () => {
      cameByHistory = false;
    },
    true,
  );
}

export function arrivedByHistory(): boolean {
  const viaHistory = cameByHistory;
  cameByHistory = false;
  const firstUse = !documentLoadUsed;
  documentLoadUsed = true;
  if (viaHistory) return true;
  if (!firstUse) return false;
  try {
    const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!entry || (entry.type !== "reload" && entry.type !== "back_forward")) return false;
    // The document may have loaded on another page and reached this one by a link.
    return new URL(entry.name).pathname === window.location.pathname;
  } catch {
    return false;
  }
}

/** Test hook: how the reader arrived is module state. */
export function resetArrivalForTests(viaHistory = false): void {
  documentLoadUsed = false;
  cameByHistory = viaHistory;
}
