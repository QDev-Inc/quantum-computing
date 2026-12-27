import { Children, isValidElement, type ReactNode } from "react";
import type { Components } from "react-markdown";
import type { Element, ElementContent } from "hast";
import { WidgetFence } from "./quantum/widget-fence";
import { WIDGET_LANGS } from "./quantum/widget-langs";
import { CodeBlock } from "./code-block";
import { MarkdownTable } from "./markdown-table";
import { lessonHref } from "@/lib/lesson-links";
import { LessonChapter, LessonLength, LessonResume } from "./lesson-chapters";
import { NotebookAnchor } from "./notebook-anchor";
import { GlossaryLink } from "./glossary-link";
import { MathDisplay } from "./math-display";
import { MATH_DISPLAY_TAG } from "@/lib/rehype-math-display";
import { checkAnchorId, fenceCardIds, parseChapterChecks } from "@/lib/lesson-checks";
import { fenceText } from "@/lib/agent/fence-text";
import { quizReviews } from "@/lib/review-chapters";
import type { Locale } from "@/i18n/types";

/**
 * The hast-to-React override map for the lesson renderer, and the two pure hast
 * helpers it needs.
 *
 * Deliberately SEPARATE from markdown-renderer.tsx, which owns the other job:
 * configuring the react-markdown/remark/rehype pipeline and importing the
 * route-scoped KaTeX stylesheet. Nothing here touches any of that. Keeping the
 * two together forced every test that wanted the pure map to first neutralize
 * the whole ESM-only pipeline (react-markdown v10 and four plugins, against a
 * ts-jest CommonJS runtime) — an identical five-line jest.mock preamble
 * copy-pasted into three suites, which broke all three whenever a plugin was
 * added or swapped. `import type { Components }` is erased at compile time, so
 * this module pulls in no ESM at runtime.
 *
 * Route scoping is unaffected: markdown-renderer.tsx remains the module the
 * /learn route pulls in, and katex.min.css is still imported from there.
 */

// react-markdown hands its overrides real hast nodes (`node?: Element`), and
// @types/hast is one of its own hard dependencies — so these walk the typed
// tree directly. A future node-shape change fails at compile time instead of
// silently returning undefined ids or empty raw text.
export function hastText(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(hastText).join("");
  return ""; // comments and anything else contribute no rendered text
}

// Only the start line is needed, to anchor heading ids back to their source
// line via the precomputed slug map.
export function headingId(
  node: Element | undefined,
  lineSlugs: Map<number, string>
): string | undefined {
  const line = node?.position?.start.line;
  return line != null ? lineSlugs.get(line) : undefined;
}

/**
 * Build the react-markdown component overrides. Heading overrides stamp a stable
 * `id` on each h2/h3 (looked up by source line, so it stays deterministic and
 * matches the table of contents); custom ```q* fences route to an interactive
 * widget (resolved + code-split per-widget by WidgetFence); all other fences
 * become a CodeBlock with copy + wrap controls; GFM tables gain an overflow
 * container so a wide gate table scrolls in place instead of the whole page.
 */
export function makeComponents(lineSlugs: Map<number, string>, locale: Locale = "en"): Components {
  return {
    // A guide's link to another guide's file becomes a link to that lesson.
    a({ node, href, children, ...rest }) {
      // A mention of one of the lesson's notebooks (rehype-notebook-links)
      // opens it, in the app that fits the reader's screen.
      // Either kind of notebook link also carries the notebooks' language
      // mark for a reader in another language.
      const notebookLink = node?.properties?.dataNotebookLink;
      if (notebookLink === "run" || notebookLink === "github") {
        return (
          <NotebookAnchor href={href} run={notebookLink === "run"} {...rest}>
            {children}
          </NotebookAnchor>
        );
      }
      // A chapter's first mention of a glossary term (rehype-glossary-links).
      const term = node?.properties?.dataGlossaryTerm;
      if (typeof term === "string" && href) {
        return (
          <GlossaryLink href={href} term={term}>
            {children}
          </GlossaryLink>
        );
      }
      return (
        <a href={lessonHref(href)} {...rest}>
          {children}
        </a>
      );
    },
    // A folded passage (remark-details). Native <details>: keyboard-operable,
    // announced as expanded or collapsed, and nothing slides when it opens.
    details({ node, children, ...rest }) {
      void node;
      return (
        <details className="my-6 rounded-card border border-(--bd) px-4 py-3" {...rest}>
          {children}
        </details>
      );
    },
    summary({ node, children, ...rest }) {
      void node;
      return (
        <summary
          className="cursor-pointer font-medium text-(--text-primary) focus-ring rounded-control"
          {...rest}
        >
          {children}
        </summary>
      );
    },
    // `rehypeChapters` wraps each `##` heading and what follows it. The
    // heading is the wrapper's first child: its id and its text move onto the
    // chapter, which draws the heading itself as the control that opens it.
    ...({
      "lesson-chapter"({ node, children }: { node?: Element; children?: ReactNode }) {
        const [heading, ...body] = Children.toArray(children);
        const h2 = node?.children[0];
        const props = node?.properties ?? {};
        return (
          <LessonChapter
            level={Number(props.dataLevel) === 3 ? 3 : 2}
            index={Number(props.dataIndex)}
            total={Number(props.dataTotal)}
            minutes={Number(props.dataMinutes)}
            widgets={Number(props.dataWidgets)}
            notebooks={Number(props.dataNotebooks ?? 0)}
            checks={parseChapterChecks(props.dataChecks)}
            slug={h2 && h2.type === "element" ? (headingId(h2, lineSlugs) ?? "") : ""}
            title={isValidElement<{ children?: ReactNode }>(heading) ? heading.props.children : null}
          >
            {body}
          </LessonChapter>
        );
      },
    } as Components),
    // How long the lesson is, and a returning reader's "Resume" link, sit under
    // the lesson's title, the first thing on the page at any width. Both render
    // nothing elsewhere.
    h1({ node, children, ...rest }) {
      void node;
      return (
        <>
          <h1 {...rest}>{children}</h1>
          <LessonLength />
          <LessonResume />
        </>
      );
    },
    // A display equation (rehype-math-display): a scroll region a keyboard
    // can reach when it is wider than the column.
    ...({
      [MATH_DISPLAY_TAG]({ children }: { children?: ReactNode }) {
        return <MathDisplay>{children}</MathDisplay>;
      },
    } as Components),
    h2({ node, children, ...rest }) {
      return (
        <h2 id={headingId(node, lineSlugs)} {...rest}>
          {children}
        </h2>
      );
    },
    h3({ node, children, ...rest }) {
      return (
        <h3 id={headingId(node, lineSlugs)} {...rest}>
          {children}
        </h3>
      );
    },
    // GFM tables (e.g. the gate table whose Matrix cells are KaTeX bmatrix
    // blocks) have an unshrinkable min-content width far past a phone
    // viewport; MarkdownTable scrolls them inside their own box (WCAG 1.4.10).
    table({ node, ...rest }) {
      void node; // destructured off so it can't leak onto the DOM <table>
      return <MarkdownTable {...rest} />;
    },
    // Overriding <pre> (not <code>) keeps the markup valid. The bare language
    // token (e.g. "qsim", "python") is read once from the `language-*` class.
    pre(props) {
      const { node, children } = props;
      const code = node?.children?.[0];
      const className =
        code && code.type === "element" ? code.properties?.className : undefined;
      const language = Array.isArray(className)
        ? className
            .map((c) => String(c))
            .find((c) => c.startsWith("language-"))
            ?.replace("language-", "")
        : undefined;
      const raw = code ? hastText(code) : "";
      // Custom ```q* fences route to a lazily-loaded interactive widget (chunked
      // per-widget so a page ships only the widgets it renders); every other fence
      // becomes a CodeBlock with the rehype-highlight token spans preserved.
      if (language && WIDGET_LANGS.has(language)) {
        // A check (a fence that makes review cards) gets an anchor, so the
        // foot of its chapter can link to it while it is untried. The root's
        // scroll-padding already clears the nav and 1.5rem more (globals.css);
        // the margin here adds only the chapter heading pinned under it, whose
        // height the chapter measures (a long title wraps), less half of that
        // 1.5rem.
        const [firstCard] = fenceCardIds(language, raw);
        // The widget as text, in this guide's language, for the static page
        // (computed here, on the server, so no kernel ships for it).
        const text = fenceText(language, raw, locale);
        // A quiz question names the chapter that teaches it, in any lesson. Its
        // title is read from that lesson's guide here, on the server.
        const reviews = language === "quiz" ? quizReviews(raw, locale) : undefined;
        const fence = (
          <WidgetFence language={language} source={raw} text={text} locale={locale} reviews={reviews} />
        );
        if (firstCard) {
          return (
            <div
              id={checkAnchorId(firstCard)}
              data-check-anchor
              className="scroll-mt-[calc(var(--chapter-head-h,4.5rem)-0.75rem)]"
            >
              {fence}
            </div>
          );
        }
        return fence;
      }
      return (
        <CodeBlock rawText={raw} language={language}>
          {children}
        </CodeBlock>
      );
    },
  };
}
