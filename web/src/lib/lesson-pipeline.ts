/**
 * The plugins that turn a GUIDE into a lesson, in order. MarkdownRenderer
 * hands them to react-markdown; lib/agent/chapters.ts runs the same list
 * through unified to read each chapter as the page draws it. One list, so a
 * plugin added to the page changes the published chapter data with it.
 *
 * Server-only, like the renderer (markdown-renderer-is-server.test.ts).
 */
import type { PluggableList } from "unified";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import { rehypeChapters } from "@/lib/rehype-chapters";
import { rehypeGlossaryLinks } from "@/lib/rehype-glossary-links";
import { rehypeNotebookLinks } from "@/lib/rehype-notebook-links";
import { rehypeLessonLinks } from "@/lib/rehype-lesson-links";
import { rehypeMathDisplay } from "@/lib/rehype-math-display";
import { rehypeInPageAnchors } from "@/lib/rehype-in-page-anchors";
import { remarkDetails } from "@/lib/remark-details";
import { KATEX_OPTIONS } from "@/lib/katex-macros";
import type { Locale } from "@/i18n/types";

export const LESSON_REMARK_PLUGINS: PluggableList = [remarkGfm, remarkMath, remarkDetails];

// The ```q* fence tokens are routed to interactive widgets by makeComponents, so
// their source is never highlighted. Naming them here skips a lowlight
// throw/catch per widget fence — 141 of them across the seven GUIDEs, each one
// an exception raised and swallowed, with react-markdown discarding the
// resulting vfile message so nothing surfaced. (The `ignoreMissing` option this
// replaces does not exist in rehype-highlight 7 — the string appears nowhere in
// the package; unknown languages are handled by that internal catch.)
const HIGHLIGHT_OPTIONS = { plainText: [...WIDGET_LANGS] };

export function lessonRehypePlugins(sectionDir: string | undefined, locale: Locale): PluggableList {
  return [
    [rehypeNotebookLinks, { dirName: sectionDir }],
    // A reference to another section (`01-foundations`, or a link to
    // its guide) is named, in this GUIDE's language, and linked.
    [rehypeLessonLinks, { locale, dirName: sectionDir }],
    // A guide links to its own headings in GitHub's form; point each
    // such link at the id this site gave the heading.
    rehypeInPageAnchors,
    // KATEX_OPTIONS is shared with the glossary's InlineMarkdown; it carries
    // the build-safety note (a malformed expression renders as a red
    // .katex-error span rather than aborting the export, and CI greps the
    // export to make sure one never ships).
    [rehypeKatex, KATEX_OPTIONS],
    // Each display equation becomes a keyboard-reachable scroll region
    // where it overflows (math-display.tsx).
    rehypeMathDisplay,
    [rehypeHighlight, HIGHLIGHT_OPTIONS],
    // After everything that draws text, so each chapter's reading estimate
    // sees the text as rendered.
    rehypeChapters,
    // Last: it needs the chapters, and the text it splits is already counted.
    [rehypeGlossaryLinks, { locale, dirName: sectionDir }],
  ];
}
