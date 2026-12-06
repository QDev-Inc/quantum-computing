import { TransitionLink } from "@/components/transition-link";
import { termSlug, type GlossaryTerm } from "@/lib/glossary";
import { InlineMarkdown } from "./inline-markdown";
import { CategoryChip } from "./category-chip";
import { SeeAlsoLinks } from "./see-also-links";

// SERVER Component: entries are prerendered once at build (glossary/page.tsx
// passes them into the client <Glossary> as ReactNode props), so the markdown/
// KaTeX pipeline inside InlineMarkdown stays out of the client bundle.

export function GlossaryEntry({
  term,
  displayTerm,
  definition,
  seeAlsoLabels,
}: {
  term: GlossaryTerm;
  /** Localized term label; defaults to English term.term. */
  displayTerm?: string;
  /** Localized definition; defaults to English term.definition. */
  definition?: string;
  /** Optional localized display labels for seeAlso English keys. */
  seeAlsoLabels?: Record<string, string>;
}) {
  // Links always use the English term slug (stable URL).
  return (
    <article
      id={termSlug(term.term)}
      className="scroll-mt-24 py-5 border-b border-(--bd)"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        <h3 className="font-display text-display-md tracking-tight">
          <TransitionLink
            href={`/glossary/${termSlug(term.term)}`}
            className="text-(--ink) hover:text-accent focus-ring rounded"
          >
            {displayTerm ?? term.term}
          </TransitionLink>
        </h3>
        <CategoryChip section={term.section} />
      </div>
      <p className="mt-2 text-(--text-secondary) leading-relaxed [&_code]:rounded [&_code]:bg-(--surface-accent-subtle) [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]">
        <InlineMarkdown>{definition ?? term.definition}</InlineMarkdown>
      </p>
      <SeeAlsoLinks refs={term.seeAlso} labels={seeAlsoLabels} />
    </article>
  );
}
