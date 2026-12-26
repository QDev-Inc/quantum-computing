/**
 * Where each glossary term is taught, and a circuit that shows it.
 *
 * Read on the server only (term-page-view.tsx resolves both at build), so none
 * of this reaches a glossary page's JavaScript. glossary-lessons.test.ts holds
 * it to the guides: every term has an entry, every anchor is a heading of the
 * lesson in both languages, and every circuit parses in the playground.
 */

import { extractHeadings } from "./extract-headings";
import { getContent } from "./content";
import { encodeShareHash } from "./circuit-url";
import { GLOSSARY_TERM_ES } from "./glossary-es";
import { LESSON_CONTENT_ID } from "./layout-regions";
import type { GlossaryTerm, SectionSlug } from "./glossary";
import type { Locale } from "@/i18n/types";

/**
 * The heading, by its id in the English guide, of the chapter that teaches a
 * term. A pair names a chapter of another lesson, where that one teaches the
 * term and its home lesson only uses it. null: no chapter teaches it, so the
 * page links to the home lesson as a whole and claims nothing more. A chapter
 * that only lists notebooks or further reading teaches no term.
 */
export const TERM_CHAPTER: Record<string, string | readonly [SectionSlug, string] | null> = {
  // Linear Algebra
  Entry: "2-matrices-adding-subtracting-scaling",
  "Identity matrix": "3-matrix-multiplication",
  "Linear equation": "1-linear-equations-and-what-solving-means",
  Matrix: "2-matrices-adding-subtracting-scaling",
  "Matrix multiplication": "3-matrix-multiplication",
  "Scalar multiplication": "2-matrices-adding-subtracting-scaling",
  Shape: "2-matrices-adding-subtracting-scaling",
  Submatrix: "4-transpose-submatrices-and-the-properties-that-hold",
  "Symmetric matrix": "4-transpose-submatrices-and-the-properties-that-hold",
  Transpose: "4-transpose-submatrices-and-the-properties-that-hold",
  "Zero matrix": "2-matrices-adding-subtracting-scaling",
  // Prerequisites
  Amplitude: "4-what-is-a-qubit-in-words",
  "Computational basis": ["01-foundations", "measurement-what-looking-costs"],
  "Dirac notation": "5-dirac-notation-decoded",
  "Expectation value": "3-probability-and-measurement-no-quantum-yet",
  "Hilbert space": null,
  "Inner product": "2-linear-algebra-for-quantum",
  Norm: "2-linear-algebra-for-quantum",
  "Tensor product": "2-linear-algebra-for-quantum",
  "Unitary matrix": "2-linear-algebra-for-quantum",
  // Foundations
  "Bell pair": "entanglement",
  "Bloch sphere": "gates-as-rotations",
  "Born rule": "measurement-what-looking-costs",
  "CNOT gate": "two-qubits-and-the-gates-that-bind-them",
  "Controlled gate": "two-qubits-and-the-gates-that-bind-them",
  Entanglement: "entanglement",
  "Global phase": "the-qubit-in-one-breath",
  "Hadamard gate": "the-named-gates-and-what-phase-does",
  Interference: ["03-algorithms", "the-shared-trick-oracles-and-phase-kickback"],
  Measurement: "measurement-what-looking-costs",
  "No-cloning theorem": null,
  "Pauli gates": "the-named-gates-and-what-phase-does",
  "Phase gate": "the-named-gates-and-what-phase-does",
  "Quantum circuit": "the-circuit-model",
  "Quantum gate": "gates-as-rotations",
  "Quantum teleportation": null,
  Qubit: "the-qubit-in-one-breath",
  "Relative phase": "the-named-gates-and-what-phase-does",
  "Rotation gate": "gates-as-rotations",
  Shots: "measurement-what-looking-costs",
  Statevector: "the-circuit-model",
  "Superdense coding": null,
  Superposition: "the-qubit-in-one-breath",
  // Hardware
  "Amazon Braket": "the-three-hardware-families",
  "Braket task": "cost-the-discipline",
  "Coherence time": "why-theres-no-single-best-quantum-computer",
  Decoherence: "noise-the-defining-reality-of-nisq",
  "Gate fidelity": "noise-the-defining-reality-of-nisq",
  LocalSimulator: "the-simulator-ladder-your-defense",
  "Native gate set": "the-three-hardware-families",
  "Neutral-atom qubit": "the-three-hardware-families",
  "Noise model": "the-simulator-ladder-your-defense",
  QPU: "the-three-hardware-families",
  "Quantum simulator": "the-simulator-ladder-your-defense",
  "Qubit connectivity": "connectivity-the-wiring-constraint",
  "Readout error": "noise-the-defining-reality-of-nisq",
  "Superconducting qubit": "the-three-hardware-families",
  Transpilation: "connectivity-the-wiring-constraint",
  "Trapped-ion qubit": "the-three-hardware-families",
  // Algorithms
  "Amplitude amplification": "grovers-search-amplitude-amplification",
  "Bernstein–Vazirani algorithm": "deutschjozsa-one-query-is-enough",
  "Deutsch–Jozsa algorithm": "deutschjozsa-one-query-is-enough",
  Eigenvalue: "quantum-phase-estimation-reading-an-eigenphase",
  Eigenvector: "quantum-phase-estimation-reading-an-eigenphase",
  "Grover's algorithm": "grovers-search-amplitude-amplification",
  "Hermitian operator": null,
  Oracle: "the-shared-trick-oracles-and-phase-kickback",
  "Quantum Fourier transform": "the-quantum-fourier-transform-interference-reads-periodicity",
  "Quantum algorithm": "the-shared-trick-oracles-and-phase-kickback",
  "Quantum phase estimation": "quantum-phase-estimation-reading-an-eigenphase",
  "Quantum speedup": "deutschjozsa-one-query-is-enough",
  // Quantum ML
  Ansatz: "qnn-architectures",
  "Barren plateau": "the-catch-barren-plateaus",
  "Cost function": "two-ways-to-learn",
  "Data encoding": "getting-data-in-encoding",
  "Parameter-shift rule": "the-model-a-pqc-is-a-neural-network",
  "Parameterized quantum circuit": "the-model-a-pqc-is-a-neural-network",
  PennyLane: "the-tooling-pennylane-braket",
  "Quantum machine learning": "the-model-a-pqc-is-a-neural-network",
  "Variational quantum circuit": "two-ways-to-learn",
  // Chemistry
  "Electronic structure": "the-molecule-problem",
  "Fermionic operator": "from-electrons-to-operators",
  "Ground-state energy": "the-molecule-problem",
  Hamiltonian: "from-electrons-to-operators",
  "Hartree–Fock": "fermions-become-qubits",
  "Jordan–Wigner transformation": "fermions-become-qubits",
  OpenFermion: null,
  "Pauli string": "the-molecule-as-a-matrix",
  "Potential energy surface": "drawing-a-chemical-bond",
  "Second quantization": "from-electrons-to-operators",
  Trotterization: null,
  "Variational quantum eigensolver": "minimizing-the-energy",
  // Hybrid Jobs
  "Amazon Braket Hybrid Jobs": "when-a-job-earns-its-keep",
  Checkpointing: "surviving-failure",
  "Classical optimizer": "when-a-job-earns-its-keep",
  "Cost Hamiltonian": ["03-algorithms", "variational-algorithms-and-qaoa"],
  "Hybrid quantum-classical algorithm": "when-a-job-earns-its-keep",
  "Mixer Hamiltonian": ["03-algorithms", "variational-algorithms-and-qaoa"],
  "Optimization loop": "compile-once-run-a-thousand-times",
  QAOA: ["03-algorithms", "variational-algorithms-and-qaoa"],
};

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
  const target = TERM_CHAPTER[term.term] ?? null;
  const [section, anchor] =
    target === null ? [term.section, null] : typeof target === "string" ? [term.section, target] : target;

  // The anchor is the lesson's own container: a term page is a place to look
  // something up, and a link with an anchor leaves the reader's place where it
  // was (lesson-body.tsx).
  let lessonHref = `/learn/${section}#${LESSON_CONTENT_ID}`;
  let chapter: string | null = null;
  const content = anchor ? await getContent(section) : null;
  if (content) {
    // The two guides carry the same headings in the same order, so a chapter
    // keeps its position across languages.
    const at = extractHeadings(content.markdown).findIndex((h) => h.slug === anchor);
    const heading = extractHeadings(locale === "es" ? content.markdownEs : content.markdown)[at];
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
