import { Glossary } from "@/components/glossary/glossary";
import { GlossaryEntry } from "@/components/glossary/glossary-entry";
import { GlossaryPageHeader } from "@/components/glossary/glossary-page-header";
import { GLOSSARY } from "@/lib/glossary";
import { GLOSSARY_ES, GLOSSARY_TERM_ES } from "@/lib/glossary-es";
import { glossaryJsonLd, jsonLdScript } from "@/lib/agent/json-ld";
import type { Locale } from "@/i18n/types";

// SERVER module: the body of /glossary and /es/glossary. The two pages differ
// only in their metadata and in the language of the DefinedTermSet markup.
export function glossaryPage(locale: Locale) {
  // Every entry (markdown + KaTeX) is rendered HERE, on the server, at build —
  // once in English and once in Spanish. The client <Glossary> only picks which
  // set to show from the learner's locale, so the pipeline never ships to the
  // browser and a search keystroke re-renders nothing but visibility.
  const entriesEn = Object.fromEntries(
    GLOSSARY.map((term) => [
      term.term,
      <GlossaryEntry
        key={`en-${term.term}`}
        term={term}
        seeAlsoLabels={Object.fromEntries(
          (term.seeAlso ?? []).map((r) => [r, r]),
        )}
      />,
    ]),
  );
  const entriesEs = Object.fromEntries(
    GLOSSARY.map((term) => [
      term.term,
      <GlossaryEntry
        key={`es-${term.term}`}
        term={term}
        displayTerm={GLOSSARY_TERM_ES[term.term] ?? term.term}
        definition={GLOSSARY_ES[term.term] ?? term.definition}
        seeAlsoLabels={Object.fromEntries(
          (term.seeAlso ?? []).map((r) => [r, GLOSSARY_TERM_ES[r] ?? r]),
        )}
      />,
    ]),
  );
  return (
    // No overflow-hidden here: it would make this wrapper a scroll container
    // and the search bar inside <Glossary> could no longer stick to the nav.
    <div className="relative">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(glossaryJsonLd(locale)) }} />
      <div className="relative max-w-4xl px-5 md:px-8 py-24">
        <GlossaryPageHeader />
        <Glossary entriesEn={entriesEn} entriesEs={entriesEs} />
      </div>
    </div>
  );
}
