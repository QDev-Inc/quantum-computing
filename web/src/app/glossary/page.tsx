// web/src/app/glossary/page.tsx
import type { Metadata } from "next";
import { Glossary } from "@/components/glossary/glossary";
import { GlossaryEntry } from "@/components/glossary/glossary-entry";
import { GlossaryPageHeader } from "@/components/glossary/glossary-page-header";
import { GLOSSARY } from "@/lib/glossary";
import { GLOSSARY_ES, GLOSSARY_TERM_ES } from "@/lib/glossary-es";
import { SITE_NAME } from "@/lib/site";
import { articleMetadata } from "@/lib/seo";

// Public and indexable (see auth-wall.tsx): no robots override here.
export const metadata: Metadata = articleMetadata({
  title: `Quantum computing glossary — ${SITE_NAME}`,
  ogTitle: "Quantum computing glossary",
  description:
    "An A-Z reference of 100 quantum computing terms, from qubits and gates to VQE and QAOA, each linked to the lesson that teaches it.",
  path: "/glossary",
});

export default function GlossaryPage() {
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
      <div className="relative max-w-4xl px-5 md:px-8 py-24">
        <GlossaryPageHeader />
        <Glossary entriesEn={entriesEn} entriesEs={entriesEs} />
      </div>
    </div>
  );
}
