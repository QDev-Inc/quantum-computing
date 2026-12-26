/**
 * What points at a chapter by its heading: the glossary's "taught in" chapter
 * for each term, and the notebook that practises a chapter. Both name the
 * English heading, and the Spanish one is found by its place in the guide, so
 * the two guides must carry the same headings in the same order.
 */
import { GLOSSARY } from "@/lib/glossary";
import { extractHeadings } from "@/lib/extract-headings";
import { anchorIn, lessonOutline, practiceIn } from "@/lib/lesson-outline";
import { getManifestSections } from "@/lib/manifest";
import { readFileSync } from "fs";
import path from "path";
import { GUIDES, REPO_ROOT } from "../_support/guides";

const guide = (slug: string, locale: "en" | "es") => GUIDES.find((g) => g.slug === slug && g.locale === locale)!.text;
const headings = (slug: string, locale: "en" | "es") => extractHeadings(guide(slug, locale));
const slugs = getManifestSections().map((s) => s.slug);

/** Chapters that list or test rather than teach. */
const NOT_TAUGHT_IN = /^(learning-objectives|prerequisites|hands-on-exercises|self-assessment|references|check-yourself|mixed-practice|placement-quiz|where-this-goes-next)$/;

describe("the two guides of a lesson", () => {
  it.each(slugs)("carry the same headings in the same order: %s", (slug) => {
    const levels = (locale: "en" | "es") => headings(slug, locale).map((h) => h.level);
    expect(levels("es")).toEqual(levels("en"));
  });
});

describe("a guide's quoted lines", () => {
  // A wrapped sentence whose next line starts with ">97%" is cut in half: the
  // rest of it renders as a quote, and the sign is lost.
  it.each(GUIDES.map((g) => [g.file, g.text]))("are quotes on purpose, not a wrapped greater-than sign: %s", (_, text) => {
    const prose = text.replace(/^```[\s\S]*?^```/gm, "");
    expect(prose.split("\n").filter((line) => /^ {0,3}>[^\s>]/.test(line))).toEqual([]);
  });
});

describe("a glossary term's chapter", () => {
  it("is a heading of the lesson the term belongs to, in both languages", () => {
    const broken = GLOSSARY.filter((t) => {
      if (!t.anchor) return false;
      const en = headings(t.section, "en");
      return !en.some((h) => h.slug === t.anchor) || !anchorIn(t.anchor, en, headings(t.section, "es"));
    }).map((t) => `${t.term} -> ${t.section}#${t.anchor}`);
    expect(broken).toEqual([]);
  });

  it("is a chapter that teaches, not a list of links or a quiz", () => {
    expect(GLOSSARY.filter((t) => t.anchor && NOT_TAUGHT_IN.test(t.anchor)).map((t) => t.term)).toEqual([]);
  });

  it("is missing only for the terms no lesson teaches", () => {
    expect(GLOSSARY.filter((t) => !t.anchor).map((t) => t.term).sort()).toEqual([
      "Hermitian operator",
      "Hilbert space",
      "No-cloning theorem",
      "OpenFermion",
      "Quantum teleportation",
      "Superdense coding",
      "Trotterization",
    ]);
  });
});

describe("a notebook's chapter", () => {
  it.each(slugs)("exists in both languages and teaches something: %s", (slug) => {
    const notebooks = getManifestSections().find((s) => s.slug === slug)!.notebooks;
    for (const locale of ["en", "es"] as const) {
      const placed = practiceIn(slug, guide(slug, "en"), guide(slug, locale));
      expect([...placed.keys()]).toEqual(notebooks.map((nb) => nb.filename));
      const ids = headings(slug, locale).map((h) => h.slug);
      for (const anchor of placed.values()) expect(ids).toContain(anchor);
      if (locale === "en") for (const anchor of placed.values()) expect(anchor).not.toMatch(NOT_TAUGHT_IN);
    }
  });

  /** Each notebook of a lesson with the place of its chapter in the guide, in notebook order. */
  const placed = (slug: string) => {
    const order = headings(slug, "en").map((h) => h.slug);
    return [...practiceIn(slug, guide(slug, "en"), guide(slug, "en"))].map(([file, anchor]) => ({
      file,
      place: order.indexOf(anchor),
    }));
  };

  // A notebook refers back to the ones before it ("the previous notebook", "the
  // ansatz from notebook 05"), so a chapter must not offer one before the
  // chapter that offers its predecessor. These two come after notebooks with
  // higher numbers: PennyLane has its own chapter late in both lessons, and
  // nothing offered before them uses them.
  const COMES_LATER: Record<string, string> = {
    "04-quantum-ml": "04-pennylane-braket.ipynb",
    "06-hybrid-jobs": "06-pennylane-jobs.ipynb",
  };

  it.each(slugs)("comes in notebook order: %s", (slug) => {
    const places = placed(slug).filter((nb) => nb.file !== COMES_LATER[slug]).map((nb) => nb.place);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it.each(Object.entries(COMES_LATER))("comes later than its number only where nothing needs it sooner: %s", (slug, file) => {
    const all = placed(slug);
    const at = all.findIndex((nb) => nb.file === file);
    // Still after every notebook it builds on.
    for (const nb of all.slice(0, at)) expect(nb.place).toBeLessThanOrEqual(all[at].place);
    // The higher-numbered ones offered first do not refer back to it.
    const sooner = all.slice(at + 1).filter((nb) => nb.place < all[at].place);
    expect(sooner.length).toBeGreaterThan(0);
    const refersBack = new RegExp(`(previous|last|earlier) notebook|notebooks? 0?${at + 1}\\b|${file.replace(".ipynb", "")}`, "i");
    for (const nb of sooner) {
      const cells = JSON.parse(readFileSync(path.join(REPO_ROOT, slug, "notebooks", nb.file), "utf8")).cells;
      const text = cells.map((c: { source: string | string[] }) => [c.source].flat().join("")).join("\n");
      expect(text.replace(/\s+/g, " ")).not.toMatch(refersBack);
    }
  });

  it("reaches the outline with its size and the link its card uses", () => {
    const en = guide("02-hardware", "en");
    const es = guide("02-hardware", "es");
    const at = anchorIn("connectivity-the-wiring-constraint", extractHeadings(en), extractHeadings(es))!;
    const [chapter] = lessonOutline("02-hardware", en, es, [{ anchor: at, title: "Conectividad", minutes: 6 }]);
    expect(chapter).toMatchObject({ anchor: at, title: "Conectividad", minutes: 6 });
    expect(chapter.practice).toEqual([
      expect.objectContaining({
        filename: "02-ionq-exploration.ipynb",
        href: expect.stringContaining("02-ionq-exploration.ipynb"),
      }),
      expect.objectContaining({
        filename: "03-iqm-exploration.ipynb",
        exercises: expect.any(Number),
        minutes: expect.any(Number),
        href: expect.stringContaining("03-iqm-exploration.ipynb"),
      }),
    ]);
  });
});
