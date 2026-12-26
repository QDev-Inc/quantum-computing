import type { Element, ElementContent, Root, RootContent } from "hast";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import { fenceChecks, fenceTaskMinutes, type ChapterCheck } from "./lesson-checks";

/**
 * Splits a rendered lesson into chapters.
 *
 * A lesson guide is one long document: 13,000 to 20,000 pixels of prose and
 * widgets under ten or so `##` headings. This rehype step wraps each `##`
 * heading and everything up to the next one in a `<lesson-chapter>` element,
 * which the renderer maps to a client component that can open and close it.
 * Whatever comes before the first `##` (the title and the lede) is left alone
 * and always shows.
 *
 * It runs after KaTeX and the highlighter, so the chapter's reading estimate
 * counts the text a reader actually sees. Only rehypeGlossaryLinks follows it.
 */

/** Words a minute for prose with equations in it. */
const WORDS_PER_MINUTE = 180;
/** A widget is worked, not read: allow it this long. A quiz is allowed it for each question. */
const MINUTES_PER_WIDGET = 1.5;

function textOf(node: ElementContent | RootContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  // KaTeX renders each expression twice (MathML for assistive tech, HTML for
  // the eye). Count it once, and cheaply: an equation is about three words.
  const cls = node.properties?.className;
  if (Array.isArray(cls) && cls.includes("katex")) return " eq eq eq ";
  return node.children.map(textOf).join(" ");
}

/** A fenced block in a widget language renders as an interactive widget. */
function isWidget(node: ElementContent | RootContent): boolean {
  if (node.type !== "element" || node.tagName !== "pre") return false;
  const code = node.children[0];
  if (!code || code.type !== "element") return false;
  const cls = code.properties?.className;
  return (
    Array.isArray(cls) &&
    cls.some((c) => WIDGET_LANGS.has(String(c).replace(/^language-/, "")))
  );
}

/** A node's text exactly as written, with nothing put between its parts. */
function rawText(node: ElementContent | RootContent): string {
  if (node.type === "text") return node.value;
  return node.type === "element" ? node.children.map(rawText).join("") : "";
}

/** The bare fence token of a `<pre><code class="language-…">` block, or null. */
function fenceLang(node: ElementContent | RootContent): string | null {
  if (node.type !== "element" || node.tagName !== "pre") return null;
  const code = node.children[0];
  if (!code || code.type !== "element") return null;
  const cls = code.properties?.className;
  const token = Array.isArray(cls) ? cls.map(String).find((c) => c.startsWith("language-")) : undefined;
  return token ? token.replace(/^language-/, "") : null;
}

/**
 * The checks (review cards) in a chapter's body, in reading order. Looked for
 * at any depth: a fence inside a list or a folded passage is still a check.
 */
export function chapterChecks(body: Array<ElementContent | RootContent>): ChapterCheck[] {
  return eachFence(body, fenceChecks).flat();
}

/** `read(lang, source)` for every fence in a chapter's body, in reading order. */
function eachFence<T>(body: Array<ElementContent | RootContent>, read: (lang: string, source: string) => T): T[] {
  const out: T[] = [];
  const visit = (node: ElementContent | RootContent) => {
    if (node.type !== "element") return;
    const lang = fenceLang(node);
    if (lang !== null) {
      out.push(read(lang, rawText(node.children[0])));
      return;
    }
    node.children.forEach(visit);
  };
  body.forEach(visit);
  return out;
}

/**
 * How many of the lesson's notebooks a chapter links (rehype-notebook-links has
 * run by now). The Hands-On chapter links them all: a minute of reading that
 * stands for hours of work, so its row counts notebooks instead of minutes.
 */
export function linkedNotebooks(body: Array<ElementContent | RootContent>): number {
  const hrefs = new Set<string>();
  const visit = (node: ElementContent | RootContent) => {
    if (node.type !== "element") return;
    if (node.properties?.dataNotebookLink) hrefs.add(String(node.properties.href));
    node.children.forEach(visit);
  };
  body.forEach(visit);
  return hrefs.size;
}

export interface ChapterMeta {
  index: number;
  minutes: number;
  widgets: number;
}

/** Reading time, with each widget worked once. */
function readingMeta(body: Array<ElementContent | RootContent>): Omit<ChapterMeta, "index"> {
  const fences = body.filter(isWidget);
  // A ```quiz is one widget holding many questions, each its own check and each
  // as much work as a card on its own. The other widgets hold one check or none.
  const worked = fences.reduce((n, fence) => n + Math.max(1, chapterChecks([fence]).length), 0);
  const words = body
    .filter((n) => !isWidget(n))
    .map(textOf)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE + worked * MINUTES_PER_WIDGET));
  return { minutes, widgets: fences.length };
}

/**
 * What a chapter's heading says about it. A chapter that ends in an applied
 * task takes the task's own time, which covers reading the brief and doing the
 * work: the reading time alone said "3 min" above an hour's work.
 */
export function chapterMeta(body: Array<ElementContent | RootContent>): Omit<ChapterMeta, "index"> {
  const { minutes, widgets } = readingMeta(body);
  return { minutes: Math.max(minutes, ...eachFence(body, fenceTaskMinutes)), widgets };
}

/**
 * A `##` section this long, with at least two `###` parts, is a container
 * and not a chapter: "Concepts" in the two on-ramp guides runs to half an hour
 * across four to six parts. Its parts become the chapters, and its own heading
 * stays on the page as a plain divider above them.
 */
const SPLIT_MINUTES = 10;

const isHeading = (node: RootContent, tag: "h2" | "h3"): node is Element =>
  node.type === "element" && node.tagName === tag;

export function rehypeChapters() {
  return (tree: Root) => {
    // 1. Group the document under its `##` headings.
    const lead: RootContent[] = [];
    const groups: Array<{ heading: Element; body: RootContent[] }> = [];
    for (const node of tree.children) {
      if (isHeading(node, "h2")) groups.push({ heading: node, body: [] });
      else if (groups.length > 0) groups[groups.length - 1].body.push(node);
      else lead.push(node);
    }

    // 2. Turn each group into one chapter, or into a divider and its parts.
    const out: RootContent[] = [...lead];
    const chapters: Element[] = [];
    const chapter = (heading: Element, body: RootContent[]) => {
      const meta = chapterMeta(body);
      const el: Element = {
        type: "element",
        tagName: "lesson-chapter",
        properties: {
          dataIndex: chapters.length,
          dataLevel: heading.tagName === "h3" ? 3 : 2,
          dataMinutes: meta.minutes,
          dataWidgets: meta.widgets,
          dataNotebooks: linkedNotebooks(body),
          // The chapter's checks as [card id, anchor card id] pairs: what its
          // foot lists as squares (see parseChapterChecks).
          dataChecks: JSON.stringify(chapterChecks(body).map((c) => [c.id, c.anchor])),
        },
        // The heading stays the first child, position and all, so the
        // renderer can stamp the same id the table of contents links to.
        children: [heading, ...(body as ElementContent[])],
      };
      chapters.push(el);
      out.push(el);
    };

    for (const { heading, body } of groups) {
      const parts = body.filter((n) => isHeading(n, "h3")).length;
      if (parts < 2 || readingMeta(body).minutes < SPLIT_MINUTES) {
        chapter(heading, body);
        continue;
      }
      out.push(heading);
      let part: { heading: Element; body: RootContent[] } | null = null;
      for (const node of body) {
        if (isHeading(node, "h3")) {
          if (part) chapter(part.heading, part.body);
          part = { heading: node, body: [] };
        } else if (part) part.body.push(node);
        else out.push(node); // the container's own opening lines
      }
      if (part) chapter(part.heading, part.body);
    }

    for (const el of chapters) el.properties.dataTotal = chapters.length;
    tree.children = out;
  };
}
