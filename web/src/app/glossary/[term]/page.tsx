import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GLOSSARY, getTermBySlug, termSlug, plainText, type GlossaryTerm } from "@/lib/glossary";
import { SITE_URL } from "@/lib/site";
import { GLOSSARY_ES } from "@/lib/glossary-es";
import { articleMetadata, truncateAtWord } from "@/lib/seo";
import { InlineMarkdown } from "@/components/glossary/inline-markdown";
import { TermDetail } from "@/components/glossary/term-detail";

interface PageProps {
  params: Promise<{ term: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return GLOSSARY.map((t) => ({ term: termSlug(t.term) }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { term: slug } = await params;
  const term = getTermBySlug(slug);
  if (!term) return { title: "Not Found" };
  // Public and indexable (see auth-wall.tsx): no robots override here.
  return articleMetadata({
    title: `${term.term} — Quantum Glossary`,
    ogTitle: term.term,
    description: truncateAtWord(plainText(term.definition), 155),
    path: `/glossary/${termSlug(term.term)}`,
  });
}

/**
 * schema.org markup for one term, so a search engine can read the page as a
 * definition: the term, its plain-text definition, its other names, and the
 * glossary it belongs to. `<` is escaped so a definition can never close the
 * script element.
 */
function definedTermJsonLd(term: GlossaryTerm): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    name: term.term,
    description: plainText(term.definition),
    ...(term.aliases?.length ? { alternateName: term.aliases } : {}),
    url: `${SITE_URL}/glossary/${termSlug(term.term)}`,
    inDefinedTermSet: {
      "@type": "DefinedTermSet",
      name: "Quantum computing glossary",
      url: `${SITE_URL}/glossary`,
    },
  }).replace(/</g, "\\u003c");
}

export default async function GlossaryTermPage({ params }: PageProps) {
  const { term: slug } = await params;
  const term = getTermBySlug(slug);
  if (!term) notFound();

  return (
    <div className="relative overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: definedTermJsonLd(term) }}
      />
      <div className="relative max-w-3xl px-5 md:px-8 py-24">
        {/* The definition (markdown + KaTeX) is rendered HERE, on the server, at
            build — once in English and once in Spanish. The client <TermDetail>
            only picks which one to show from the learner's locale, so the
            react-markdown/remark-math/rehype-katex pipeline never ships to the
            browser. Rendering it inside the client shell instead is what put a
            384 KB KaTeX chunk on all 89 of these pages; the same split already
            keeps it off /glossary (see glossary/page.tsx). */}
        <TermDetail
          term={term}
          definitionEn={<InlineMarkdown>{term.definition}</InlineMarkdown>}
          definitionEs={
            <InlineMarkdown>
              {GLOSSARY_ES[term.term] ?? term.definition}
            </InlineMarkdown>
          }
        />
      </div>
    </div>
  );
}
