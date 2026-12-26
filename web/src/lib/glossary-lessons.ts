/**
 * Where each glossary term is taught, and a circuit that shows it.
 *
 * Read on the server only (term-page-view.tsx resolves both at build), so none
 * of this reaches a glossary page's JavaScript. glossary-lessons.test.ts holds
 * it to the guides: every chapter exists in both languages, and every circuit
 * parses in the playground. The chapter itself is the term's `anchor` in
 * glossary.ts, which the lessons' own glossary links read too.
 */

import { extractHeadings } from "./extract-headings";
import { getContent } from "./content";
import { encodeShareHash } from "./circuit-url";
import { GLOSSARY_TERM_ES } from "./glossary-es";
import { LESSON_CONTENT_ID } from "./layout-regions";
import { anchorIn } from "./lesson-outline";
import type { GlossaryTerm, SectionSlug } from "./glossary";
import type { Locale } from "@/i18n/types";

const BELL = "H 0\nCNOT 0 1";

/**
 * A circuit in the playground's language that shows a gate or a state. Only
 * terms the state readout or the diagram makes visible: a global phase, for
 * one, changes nothing a learner could see there.
 */
export const TERM_CIRCUIT: Record<string, string> = {
  Amplitude: "RY 0 theta",
  "Computational basis": "qubits 2\nX 1",
  "Tensor product": "H 0\nX 1",
  "Bell pair": BELL,
  "Bloch sphere": "RY 0 theta",
  "Born rule": "RY 0 theta",
  "CNOT gate": "X 0\nCNOT 0 1",
  "Controlled gate": "X 0\nCNOT 0 1",
  Entanglement: BELL,
  "Hadamard gate": "H 0",
  Interference: "H 0\nZ 0\nH 0",
  Measurement: "H 0",
  "Pauli gates": "X 0",
  "Phase gate": "H 0\nS 0",
  "Quantum circuit": BELL,
  "Quantum gate": "X 0",
  Qubit: "RY 0 theta",
  "Relative phase": "H 0\nZ 0",
  "Rotation gate": "RY 0 theta",
  Shots: "H 0",
  Statevector: BELL,
  "Superdense coding": "H 0\nCNOT 0 1\nZ 0\nX 0\nCNOT 0 1\nH 0",
  Superposition: "H 0",
  "Parameterized quantum circuit": "RY 0 theta\nCNOT 0 1",
  "Hartree–Fock": "qubits 4\nX 0\nX 1",
};

/** One term's ways on, in one language. */
export interface TermOnward {
  section: SectionSlug;
  /** The lesson's address, at the chapter where one teaches the term. */
  lessonHref: string;
  /** The chapter's title without its list number, or null. */
  chapter: string | null;
  /** The playground with the term's circuit loaded, or null. */
  playgroundHref: string | null;
}

/** "3. Matrix multiplication" → "Matrix multiplication": the number is a position, not a name. */
const withoutNumber = (title: string) => title.replace(/^\d+\.\s+/, "");

export async function termOnward(term: GlossaryTerm, locale: Locale): Promise<TermOnward> {
  const { section, anchor } = term;

  // The anchor is the lesson's own container: a term page is a place to look
  // something up, and a link with an anchor leaves the reader's place where it
  // was (lesson-body.tsx).
  let lessonHref = `/learn/${section}#${LESSON_CONTENT_ID}`;
  let chapter: string | null = null;
  const content = anchor ? await getContent(section) : null;
  if (content) {
    const english = extractHeadings(content.markdown);
    const headings = locale === "es" ? extractHeadings(content.markdownEs) : english;
    const slug = anchorIn(anchor!, english, headings);
    const heading = headings.find((h) => h.slug === slug);
    if (!heading) throw new Error(`${term.term}: no heading "${anchor}" in ${section} (${locale})`);
    lessonHref = `/learn/${section}#${heading.slug}`;
    chapter = withoutNumber(heading.text);
  }

  const src = TERM_CIRCUIT[term.term];
  const name = locale === "es" ? (GLOSSARY_TERM_ES[term.term] ?? term.term) : term.term;
  return {
    section,
    lessonHref,
    chapter,
    playgroundHref: src ? `/playground#${encodeShareHash({ name, src })}` : null,
  };
}
