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
import { GUIDES } from "../_support/guides";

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
      "Computational basis",
      "Hilbert space",
      "No-cloning theorem",
      "OpenFermion",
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

  // These three guides say "complete these notebooks in order", and later
  // notebooks use what earlier ones build, so a chapter must not offer one
  // before the chapter that offers its predecessor.
  it.each(["00-linear-algebra", "00-prereqs", "01-foundations"])("comes in notebook order: %s", (slug) => {
    const order = headings(slug, "en").map((h) => h.slug);
    const places = [...practiceIn(slug, guide(slug, "en"), guide(slug, "en")).values()].map((a) => order.indexOf(a));
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it("reaches the outline with its size and the link its card uses", () => {
    const en = guide("02-hardware", "en");
    const es = guide("02-hardware", "es");
    const at = anchorIn("connectivity-the-wiring-constraint", extractHeadings(en), extractHeadings(es))!;
    const [chapter] = lessonOutline("02-hardware", en, es, [{ anchor: at, title: "Conectividad", minutes: 6 }]);
    expect(chapter).toMatchObject({ anchor: at, title: "Conectividad", minutes: 6 });
    expect(chapter.practice).toEqual([
      expect.objectContaining({
        filename: "03-iqm-exploration.ipynb",
        exercises: expect.any(Number),
        minutes: expect.any(Number),
        href: expect.stringContaining("03-iqm-exploration.ipynb"),
      }),
    ]);
  });
});
