import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { WIDGET_LANGS } from "./quantum/widget-langs";
import { makeComponents } from "./markdown-components";
import { rehypeChapters } from "@/lib/rehype-chapters";
import { rehypeNotebookLinks } from "@/lib/rehype-notebook-links";
import { rehypeLessonLinks } from "@/lib/rehype-lesson-links";
import { rehypeMathDisplay } from "@/lib/rehype-math-display";
import type { Locale } from "@/i18n/types";
import { rehypeInPageAnchors } from "@/lib/rehype-in-page-anchors";
import { remarkDetails } from "@/lib/remark-details";
import { buildLineSlugMap } from "@/lib/extract-headings";
import { KATEX_OPTIONS } from "@/lib/katex-macros";
// KaTeX styles ship only with the routes that render math (here and the
// glossary's InlineMarkdown), not in the global stylesheet every funnel page
// pays for. The `.katex-display` overflow rule stays in globals.css. The
// github-dark highlight theme is scoped the same way, from code-block.tsx.
import "katex/dist/katex.min.css";

interface MarkdownRendererProps {
  content: string;
  /**
   * Source-line -> heading-slug map. The lesson page already computes this from
   * its own extractHeadings call; passing it in avoids a second full scan of the
   * GUIDE. Falls back to recomputing when a caller renders the renderer standalone.
   */
  lineSlugs?: Map<number, string>;
  /**
   * The section's directory, so a mention of one of its notebooks
   * (`notebooks/03-qft.ipynb`) can become a link to it.
   */
  sectionDir?: string;
  /**
   * The language this GUIDE is written in. A reference to another section is
   * given that section's name in it (rehype-lesson-links).
   */
  locale?: Locale;
}

// The ```q* fence tokens are routed to interactive widgets by makeComponents, so
// their source is never highlighted. Naming them here skips a lowlight
// throw/catch per widget fence — 141 of them across the seven GUIDEs, each one
// an exception raised and swallowed, with react-markdown discarding the
// resulting vfile message so nothing surfaced. (The `ignoreMissing` option this
// replaces does not exist in rehype-highlight 7 — the string appears nowhere in
// the package; unknown languages are handled by that internal catch.)
const HIGHLIGHT_OPTIONS = { plainText: [...WIDGET_LANGS] };

/**
 * SERVER Component, and the same rule inline-markdown.tsx states: react-markdown
 * plus remark-gfm, remark-math, rehype-katex and rehype-highlight is by far the
 * heaviest thing this app can import, and it only ever needs to run at build —
 * a GUIDE is a fixed string. Rendering it from inside a "use client" module
 * ships all of it to the browser instead: lesson-body.tsx did exactly that, and
 * until 2026-09-05 every one of the seven lesson pages loaded TWO chunks for
 * it — the markdown/KaTeX pipeline at 384 KB (112 KB gz) and highlight.js at
 * 221 KB (63 KB gz), 169 KB gz between them. learn/[section]/page.tsx now calls
 * this on the server, once per locale, and passes the finished trees into
 * <LessonBody> as props.
 *
 * markdown-renderer-is-server.test.ts enforces this, because a comment saying
 * it is what was already there when both callers broke it.
 */
export function MarkdownRenderer({
  content,
  lineSlugs: propLineSlugs,
  sectionDir,
  locale = "en",
}: MarkdownRendererProps) {
  // Computed once per render (Server Component): the renderer assigns heading ids
  // from the same slug source the table of contents reads, so anchors line up.
  const lineSlugs = propLineSlugs ?? buildLineSlugMap(content);
  const components = makeComponents(lineSlugs, locale);

  return (
    <article className="prose max-w-none prose-headings:scroll-mt-20">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkDetails]}
        rehypePlugins={[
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
          // Last, so each chapter's reading estimate sees the rendered text.
          rehypeChapters,
        ]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}
