import { termSlug, readableText, type GlossaryTerm } from "@/lib/glossary";
import { GLOSSARY_ES, GLOSSARY_TERM_ES } from "@/lib/glossary-es";
import { termOnward } from "@/lib/glossary-lessons";
import { SITE_URL } from "@/lib/site";
import { articleMetadata, truncateAtWord } from "@/lib/seo";
import { localizePath } from "@/i18n/routes";
import type { Locale } from "@/i18n/types";
import type { Metadata } from "next";
import { InlineMarkdown } from "./inline-markdown";
import { TermDetail } from "./term-detail";

// SERVER module shared by the two routes that render one glossary term:
// /glossary/[term] (English) and /es/glossary/[term] (Spanish). Both use the
// English slug, so the two pages of a term differ only by the /es prefix.

/** The term's name and definition in the page's language. */
function localized(term: GlossaryTerm, locale: Locale) {
  if (locale === "es") {
    return {
      name: GLOSSARY_TERM_ES[term.term] ?? term.term,
      definition: GLOSSARY_ES[term.term] ?? term.definition,
    };
  }
  return { name: term.term, definition: term.definition };
}

/** Public and indexable in both languages (see auth-wall.tsx): no robots override. */
export function termMetadata(term: GlossaryTerm, locale: Locale): Metadata {
  const { name, definition } = localized(term, locale);
  return articleMetadata({
    title: locale === "es" ? `${name} — Glosario cuántico` : `${name} — Quantum Glossary`,
    ogTitle: name,
    description: truncateAtWord(readableText(definition), 155),
    path: `/glossary/${termSlug(term.term)}`,
    locale,
  });
}

/**
 * schema.org markup for one term, so a search engine can read the page as a
 * definition: the term, its plain-text definition, its other names, the
 * language, and the glossary it belongs to. Math is written out as text
 * (|0⟩, ℂ², ⊗) rather than dropped, so the description still reads. On the Spanish page the English
 * name is listed as another name, because that is the word most sources use.
 * `<` is escaped so a definition can never close the script element.
 */
export function definedTermJsonLd(term: GlossaryTerm, locale: Locale): string {
  const { name, definition } = localized(term, locale);
  const otherNames = [
    ...(locale === "es" && name !== term.term ? [term.term] : []),
    ...(term.aliases ?? []),
  ];
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    name,
    description: readableText(definition),
    ...(otherNames.length ? { alternateName: otherNames } : {}),
    inLanguage: locale,
    url: `${SITE_URL}${localizePath(`/glossary/${termSlug(term.term)}`, locale)}`,
    inDefinedTermSet: {
      "@type": "DefinedTermSet",
      name: locale === "es" ? "Glosario de computación cuántica" : "Quantum computing glossary",
      url: `${SITE_URL}${localizePath("/glossary", locale)}`,
    },
  }).replace(/</g, "\\u003c");
}

/** The page body. Called, not rendered, by the two routes: it reads the guides, so it is async. */
export async function glossaryTermView(term: GlossaryTerm, locale: Locale) {
  const [onwardEn, onwardEs] = await Promise.all([termOnward(term, "en"), termOnward(term, "es")]);
  return (
    <div className="relative overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: definedTermJsonLd(term, locale) }}
      />
      <div className="relative max-w-3xl px-5 md:px-8 py-24">
        {/* The definition (markdown + KaTeX) is rendered HERE, on the server, at
            build — once in English and once in Spanish. The client <TermDetail>
            only picks which one to show from the page's language, so the
            react-markdown/remark-math/rehype-katex pipeline never ships to the
            browser. Rendering it inside the client shell instead is what put a
            384 KB KaTeX chunk on every one of these pages; the same split
            already keeps it off /glossary (see glossary/page.tsx). */}
        <TermDetail
          term={term}
          definitionEn={<InlineMarkdown>{term.definition}</InlineMarkdown>}
          definitionEs={
            <InlineMarkdown>{GLOSSARY_ES[term.term] ?? term.definition}</InlineMarkdown>
          }
          onwardEn={onwardEn}
          onwardEs={onwardEs}
        />
      </div>
    </div>
  );
}
