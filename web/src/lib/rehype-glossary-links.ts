import type { Element, ElementContent, Root } from "hast";
import { localizePath } from "@/i18n/routes";
import type { Locale } from "@/i18n/types";
import { GLOSSARY, termSlug, type GlossaryTerm } from "./glossary";
import { GLOSSARY_TERM_ES } from "./glossary-es";

/**
 * Links a chapter's first mention of a glossary term to that term's page.
 *
 * A learner in the algorithms lesson meets "relative phase", which was taught
 * two lessons earlier. The glossary defines it, and until this step no lesson
 * linked to it. The rules keep the links few enough to read past:
 *
 * - at most MAX_LINKS_PER_CHAPTER a chapter, one for each term, in reading
 *   order;
 * - never a term this lesson teaches: its own chapter is the better definition;
 * - never an everyday word of the course ("qubit", "gate", "matrix"), which
 *   would spend the whole allowance on words nobody stops at (EVERYDAY);
 * - only in prose. Code, math, headings, existing links, the summary line of a
 *   folded passage and widgets (a fenced block) are left as they are, and so is
 *   a list item that already holds a link: those are lists of notebooks and
 *   further reading.
 *
 * It runs AFTER rehypeChapters, which gives it the chapters to count by, and
 * means the split text nodes it leaves cannot change a reading estimate. The
 * renderer draws the anchors through GlossaryLink. The lesson's markdown copy
 * is built from the GUIDE itself and is not touched; it lists the lesson's
 * terms at its end.
 */
export const MAX_LINKS_PER_CHAPTER = 4;

/** Terms the course uses in nearly every paragraph, or as ordinary words. */
const EVERYDAY = new Set([
  "Qubit",
  "Quantum gate",
  "Quantum circuit",
  "Quantum algorithm",
  "Measurement",
  "Shots",
  "Matrix",
  "Shape",
  "Entry",
  "Norm",
  "Amazon Braket",
]);

/** Aliases the glossary's search accepts that are too plain, or too short, to link in running prose. */
const NOT_LINKED = new Set([
  "EPR", "CX", "CZ", "RX", "RY", "RZ", "T1", "T2", "HF", "PES", "kron", "np.eye", "A.T", "bra", "ket", "braket",
  "overlap", "mean", "observable", "symmetric", "transposed", "block", "slice", "simulator", "topology", "routing",
  "compilation", "fidelity", "embedding", "optimizer", "mixer", "teleportation", "ground state", "state space",
  "linear system", "training loop", "hybrid algorithm", "mean field", "normalize", "normalization", "black box",
  "wavefunction",
]);

/**
 * Longer names that hold a term's word and mean something else: "amplitude
 * damping" is a kind of noise. Text inside one is never linked.
 */
const NOT_THE_TERM: Record<Locale, string[]> = {
  en: ["amplitude damping", "amplitude encoding", "amplitude estimation", "unitary coupled cluster"],
  es: [
    "amortiguamiento de amplitud",
    "codificación de amplitud",
    "codificación por amplitud",
    "estimación de amplitud",
    "estimación de amplitudes",
    "solucionador variacional de autovalores",
  ],
};

/** Ways the English guides write a term that its glossary entry does not list. */
const ALSO_EN: Record<string, string[]> = {
  "Unitary matrix": ["unitary"],
  "CNOT gate": ["CNOT"],
  "Hadamard gate": ["Hadamard"],
  "Hermitian operator": ["Hermitian"],
  "Grover's algorithm": ["Grover"],
};

/**
 * Ways the Spanish guides write a term. The glossary has one Spanish name for
 * each, and the guides say "puerta" where it says "compuerta".
 */
const ALSO_ES: Record<string, string[]> = {
  Amplitude: ["amplitudes"],
  "Bell pair": ["pares de Bell", "estado de Bell", "estados de Bell"],
  "CNOT gate": ["CNOT"],
  "Hadamard gate": ["Hadamard"],
  Superposition: ["superposiciones"],
  // Not "unitario" alone: "vector unitario" is a unit vector.
  "Unitary matrix": ["matrices unitarias", "transformación unitaria"],
  "Inner product": ["producto interno"],
  "Tensor product": ["producto de Kronecker"],
  "Hermitian operator": ["hermitiano", "hermitiana", "hermitianos", "hermitianas"],
  Eigenvalue: ["autovalores", "valor propio", "valores propios"],
  Eigenvector: ["autovectores", "autoestado", "autoestados"],
  "Expectation value": ["valores esperados", "valor de expectación"],
  "Pauli gates": ["puertas de Pauli", "matrices de Pauli"],
  "Phase gate": ["puerta de fase", "puertas de fase"],
  "Rotation gate": ["puerta de rotación", "puertas de rotación"],
  "Controlled gate": ["puerta controlada", "puertas controladas"],
  "Relative phase": ["fases relativas"],
  Statevector: ["vectores de estado"],
  "Quantum simulator": ["simuladores cuánticos"],
  "Native gate set": ["puertas nativas", "conjunto de puertas nativas"],
  "Gate fidelity": ["fidelidad de puerta", "fidelidad de puertas"],
  "Trapped-ion qubit": ["iones atrapados"],
  "Neutral-atom qubit": ["átomos neutros"],
  Oracle: ["oráculos"],
  "Grover's algorithm": ["Grover", "búsqueda de Grover"],
  "Quantum teleportation": ["teletransportación cuántica"],
  "Parameterized quantum circuit": ["circuitos cuánticos parametrizados"],
  "Data encoding": ["mapa de características", "mapas de características"],
  "Cost function": ["función de costo", "función de pérdida"],
  "Barren plateau": ["mesetas estériles"],
  "Ground-state energy": ["energía fundamental"],
  "Pauli string": ["cadenas de Pauli"],
  "Classical optimizer": ["optimizadores clásicos"],
  "Cost Hamiltonian": ["hamiltoniano de costo"],
  "Mixer Hamiltonian": ["hamiltoniano de mezcla"],
  Transpose: ["traspuesta"],
};

interface Form {
  /** The term to link, or null for a phrase that is only stepped over. */
  term: GlossaryTerm | null;
  text: string;
}

/**
 * Every spelling to look for, longest first, so a longer name wins over a
 * shorter one inside it. The names this lesson does not link (its own terms,
 * everyday words, NOT_THE_TERM) are looked for too, and stepped over: in the
 * algorithms lesson "amplitude amplification" is the lesson's own term and must
 * not turn into a link on "amplitude".
 */
function formsFor(locale: Locale, home: string): Form[] {
  const out: Form[] = NOT_THE_TERM[locale].map((text) => ({ term: null, text }));
  for (const term of GLOSSARY) {
    const linked = term.section !== home && !EVERYDAY.has(term.term);
    const own = locale === "es" ? [GLOSSARY_TERM_ES[term.term] ?? term.term] : [term.term];
    const also = (locale === "es" ? ALSO_ES : ALSO_EN)[term.term] ?? [];
    // In Spanish only the names that are not English words carry over: VQE, QFT, COBYLA.
    const aliases = (term.aliases ?? []).filter(
      (a) => !NOT_LINKED.has(a) && (locale === "en" || isAcronym(a)),
    );
    for (const text of new Set([...own, ...also, ...aliases])) out.push({ term: linked ? term : null, text });
  }
  return out.sort((a, b) => b.text.length - a.text.length);
}

/** One word with two capitals or a digit in it ("VQE", "SV1"): matched exactly as written. */
function isAcronym(text: string): boolean {
  return !/\s/.test(text) && ((text.match(/\p{Lu}/gu) ?? []).length > 1 || /\d/.test(text));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function patternFor(text: string, locale: Locale): string {
  const body = escape(text)
    .replace(/\s+/g, "\\s+")
    .replace(/[-–]/g, "[-–]")
    .replace(/['’]/g, "['’]");
  // An English plural is the same mention; Spanish plurals are listed above.
  const plural = locale === "en" && /\p{Ll}$/u.test(text) && !text.endsWith("s") ? "s?" : "";
  return `(?<![\\p{L}\\p{N}_\\-–])${body}${plural}(?![\\p{L}\\p{N}_\\-–])`;
}

interface Matcher {
  term: GlossaryTerm | null;
  re: RegExp;
}

const matchers = new Map<string, Matcher[]>();
function matchersFor(locale: Locale, home: string): Matcher[] {
  const key = `${locale}:${home}`;
  let found = matchers.get(key);
  if (!found) {
    found = formsFor(locale, home).map(({ term, text }) => ({
      term,
      re: new RegExp(patternFor(text, locale), isAcronym(text) ? "gu" : "giu"),
    }));
    matchers.set(key, found);
  }
  return found;
}

const SKIP_TAGS = new Set(["a", "code", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "summary", "button", "math", "svg"]);

function isSkipped(el: Element): boolean {
  if (SKIP_TAGS.has(el.tagName)) return true;
  // KaTeX's own markup, and the scroll region around a display equation.
  const cls = el.properties?.className;
  const names = Array.isArray(cls) ? cls.map(String) : [];
  if (names.some((c) => c.startsWith("katex") || c.startsWith("math"))) return true;
  return el.tagName === "li" && holdsLink(el);
}

function holdsLink(el: Element): boolean {
  return el.children.some((c) => c.type === "element" && (c.tagName === "a" || holdsLink(c)));
}

/** The first mention in a piece of text of a term not linked yet, or null. */
function firstMention(text: string, candidates: Matcher[], used: ReadonlySet<string>) {
  let from = 0;
  for (;;) {
    let best: { term: GlossaryTerm | null; at: number; length: number } | null = null;
    // Longest first, so at one position the first to match is the longest.
    for (const { term, re } of candidates) {
      re.lastIndex = from;
      const m = re.exec(text);
      if (m && (!best || m.index < best.at)) best = { term, at: m.index, length: m[0].length };
    }
    if (!best) return null;
    if (best.term && !used.has(best.term.term)) return { ...best, term: best.term };
    from = best.at + best.length;
  }
}

function linkChapter(chapter: Element, candidates: Matcher[], locale: Locale) {
  const used = new Set<string>();
  const walk = (parent: Element) => {
    for (let i = 0; i < parent.children.length && used.size < MAX_LINKS_PER_CHAPTER; i++) {
      const child = parent.children[i];
      if (child.type === "element") {
        if (!isSkipped(child)) walk(child);
        continue;
      }
      if (child.type !== "text") continue;
      const hit = firstMention(child.value, candidates, used);
      if (!hit) continue;
      used.add(hit.term.term);
      const end = hit.at + hit.length;
      const parts: ElementContent[] = [];
      if (hit.at > 0) parts.push({ type: "text", value: child.value.slice(0, hit.at) });
      parts.push({
        type: "element",
        tagName: "a",
        properties: {
          href: localizePath(`/glossary/${termSlug(hit.term.term)}`, locale),
          dataGlossaryTerm: locale === "es" ? (GLOSSARY_TERM_ES[hit.term.term] ?? hit.term.term) : hit.term.term,
        },
        children: [{ type: "text", value: child.value.slice(hit.at, end) }],
      });
      if (end < child.value.length) parts.push({ type: "text", value: child.value.slice(end) });
      parent.children.splice(i, 1, ...parts);
      // Go on with the text after the link, on the next pass of the loop.
      i += parts.findIndex((p) => p.type === "element");
    }
  };
  walk(chapter);
}

export function rehypeGlossaryLinks(options: { locale: Locale; dirName?: string }) {
  const { locale, dirName } = options;
  return (tree: Root) => {
    if (!dirName) return;
    const candidates = matchersFor(locale, dirName);
    for (const node of tree.children) {
      if (node.type === "element" && node.tagName === "lesson-chapter") linkChapter(node, candidates, locale);
    }
  };
}
