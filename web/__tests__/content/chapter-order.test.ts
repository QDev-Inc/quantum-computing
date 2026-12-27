/**
 * Which chapter each stored number means, for every lesson.
 *
 * A learner's read marks and reading position name a chapter by number. The
 * list below is what those numbers have meant since they were first written:
 * the place in a lesson's list is the number. Moving, adding or removing a
 * chapter without telling chapter-order.ts would hand a learner's marks to a
 * different chapter, silently and for good, so this suite compares the list
 * with the guides through chapter-order.ts and fails until the two agree.
 *
 * To change a lesson's chapters: never edit or reorder a line here. A new
 * chapter goes at the END of its lesson's list; a removed one keeps its line.
 * Then write the page's order in chapter-order.ts, without the removed ones.
 */
import { extractHeadings, type Heading } from "@/lib/extract-headings";
import { chapterPosition, chapterPositions, storedChapter } from "@/lib/chapter-order";
import { getManifestSections } from "@/lib/manifest";
import { GUIDES } from "../_support/guides";

const STORED: Record<string, string[]> = {
  "00-linear-algebra": [
    "learning-objectives",
    "prerequisites",
    "who-should-skip-this-module",
    "setup-nothing-to-install",
    "1-linear-equations-and-what-solving-means",
    "2-matrices-adding-subtracting-scaling",
    "3-matrix-multiplication",
    "4-transpose-submatrices-and-the-properties-that-hold",
    "hands-on-exercises",
    "self-assessment",
    "references",
    "check-yourself",
  ],
  "00-prereqs": [
    "learning-objectives",
    "prerequisites-for-this-prerequisites-module",
    "how-this-module-is-different-from-the-rest-of-the-curriculum",
    "setup-nothing-to-install",
    "1-python-and-numpy-warm-up",
    "2-linear-algebra-for-quantum",
    "3-probability-and-measurement-no-quantum-yet",
    "4-what-is-a-qubit-in-words",
    "5-dirac-notation-decoded",
    "6-bloch-sphere-playground",
    "hands-on-exercises",
    "self-assessment",
    "references",
    "placement-quiz",
  ],
  "01-foundations": [
    "the-qubit-in-one-breath",
    "measurement-what-looking-costs",
    "gates-as-rotations",
    "the-named-gates-and-what-phase-does",
    "the-circuit-model",
    "two-qubits-and-the-gates-that-bind-them",
    "entanglement",
    "build-and-debug-entangled-states",
    "check-yourself",
    "hands-on-exercises",
    "where-this-goes-next",
    "references",
    "put-it-to-work",
  ],
  "02-hardware": [
    "why-theres-no-single-best-quantum-computer",
    "noise-the-defining-reality-of-nisq",
    "connectivity-the-wiring-constraint",
    "the-three-hardware-families",
    "the-simulator-ladder-your-defense",
    "cost-the-discipline",
    "choosing-a-device",
    "mixed-practice",
    "hands-on-exercises",
    "where-this-goes-next",
    "references",
    "put-it-to-work",
  ],
  "03-algorithms": [
    "the-shared-trick-oracles-and-phase-kickback",
    "deutschjozsa-one-query-is-enough",
    "grovers-search-amplitude-amplification",
    "the-quantum-fourier-transform-interference-reads-periodicity",
    "quantum-phase-estimation-reading-an-eigenphase",
    "variational-algorithms-and-qaoa",
    "amplitude-estimation-and-a-check",
    "mixed-practice",
    "hands-on-exercises",
    "where-this-goes-next",
    "references",
  ],
  "04-quantum-ml": [
    "getting-data-in-encoding",
    "the-model-a-pqc-is-a-neural-network",
    "two-ways-to-learn",
    "qnn-architectures",
    "the-catch-barren-plateaus",
    "the-tooling-pennylane-braket",
    "does-it-actually-help-and-a-check",
    "mixed-practice",
    "hands-on-exercises",
    "where-this-goes-next",
    "references",
  ],
  "05-quantum-chemistry": [
    "learning-objectives",
    "prerequisites",
    "the-molecule-problem",
    "from-electrons-to-operators",
    "fermions-become-qubits",
    "the-molecule-as-a-matrix",
    "minimizing-the-energy",
    "drawing-a-chemical-bond",
    "designing-the-ansatz",
    "scaling-up-basis-sets-and-active-space",
    "where-this-matters",
    "mixed-practice",
    "hands-on-exercises",
    "references",
  ],
  "06-hybrid-jobs": [
    "learning-objectives",
    "prerequisites",
    "when-a-job-earns-its-keep",
    "inside-a-hybrid-job",
    "compile-once-run-a-thousand-times",
    "the-job-lifecycle-and-its-metrics",
    "surviving-failure",
    "bringing-your-own-environment",
    "keeping-the-bill-in-check",
    "pennylane-and-cuda-q",
    "mixed-practice",
    "hands-on-exercises",
    "references",
    "put-it-to-work",
  ],
};

/** A section the renderer splits: its `###` parts are the chapters (rehype-chapters SPLIT_MINUTES). */
const SPLIT = new Set(["concepts"]);

function chaptersOf(guide: string): Heading[] {
  const out: Heading[] = [];
  let split = false;
  for (const h of extractHeadings(guide)) {
    if (h.level === 2) split = SPLIT.has(h.slug);
    if (h.level === 2 ? !split : split) out.push(h);
  }
  return out;
}
const english = (slug: string) => GUIDES.find((g) => g.slug === slug && g.locale === "en")!.text;

describe("the number a chapter is stored under", () => {
  it("covers every lesson", () => {
    expect(Object.keys(STORED)).toEqual(getManifestSections().map((s) => s.slug));
  });

  it.each(Object.keys(STORED))("means the same chapter it always has: %s", (slug) => {
    const page = chaptersOf(english(slug)).map((h) => h.slug);
    expect(page).toEqual(page.map((_, position) => STORED[slug][storedChapter(slug, position)]));
    // Every chapter on the page has a number of its own, and the way back agrees.
    const numbers = page.map((_, position) => storedChapter(slug, position));
    expect(new Set(numbers).size).toBe(page.length);
    expect(numbers.map((n) => chapterPosition(slug, n))).toEqual(page.map((_, position) => position));
    // A chapter that has been removed is no longer anywhere on the page.
    STORED[slug].forEach((anchor, n) => {
      if (!page.includes(anchor)) expect(chapterPosition(slug, n)).toBeNull();
    });
  });

  it("is nowhere on the page once a listed lesson has no such chapter", () => {
    // 12 is a number Linear Algebra's order does not hold, as a removed chapter's would be.
    expect(chapterPosition("00-linear-algebra", 12)).toBeNull();
    expect(chapterPositions("00-linear-algebra", [12, 11, 0])).toEqual([0, 8]);
    expect(chapterPositions("03-algorithms", [12, 11, 0])).toEqual([0, 11, 12]);
  });

  it("puts Linear Algebra's quiz before the notebooks and the references", () => {
    const page = chaptersOf(english("00-linear-algebra")).map((h) => h.slug);
    expect(page.slice(8)).toEqual(["check-yourself", "hands-on-exercises", "self-assessment", "references"]);
    expect(storedChapter("00-linear-algebra", 8)).toBe(11);
  });

  it("keeps the marks made before a lesson gained its applied task", () => {
    // References was 11 in Foundations, and still is, one place further down.
    expect(chapterPosition("01-foundations", 11)).toBe(12);
    // The new chapter's number was never stored, so nobody starts with it read.
    expect(storedChapter("01-foundations", 10)).toBe(12);
    expect(chapterPositions("01-foundations", [9, 10, 11])).toEqual([9, 11, 12]);
  });

  it("leaves every other lesson, and an unknown one, as stored", () => {
    for (const slug of ["03-algorithms", "constructor", "no-such-lesson"]) {
      expect([0, 5, 40].map((n) => storedChapter(slug, n))).toEqual([0, 5, 40]);
      expect([0, 5, 40].map((n) => chapterPosition(slug, n))).toEqual([0, 5, 40]);
    }
  });
});
