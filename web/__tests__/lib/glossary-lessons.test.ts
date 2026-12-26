import { GLOSSARY } from "@/lib/glossary";
import { TERM_CHAPTER, TERM_CIRCUIT, termOnward } from "@/lib/glossary-lessons";
import { decodeShareHash } from "@/lib/circuit-url";
import { parseProgram } from "@/components/quantum/qsim-dsl";
import { getContent } from "@/lib/content";
import { extractHeadings } from "@/lib/extract-headings";
import { getSections } from "@/lib/sections";

const names = GLOSSARY.map((t) => t.term);

describe("where a glossary term leads", () => {
  it("has a decision for every term, and none for a term that is gone", () => {
    expect(Object.keys(TERM_CHAPTER).sort()).toEqual([...names].sort());
    for (const term of Object.keys(TERM_CIRCUIT)) expect(names).toContain(term);
  });

  it("keeps the two guides' headings in step, which is how a chapter is found in Spanish", async () => {
    for (const { slug } of getSections()) {
      const content = (await getContent(slug))!;
      const levels = (md: string) => extractHeadings(md).map((h) => h.level);
      expect([slug, levels(content.markdownEs)]).toEqual([slug, levels(content.markdown)]);
    }
  });

  it("resolves every term to a chapter that exists, in both languages", async () => {
    for (const term of GLOSSARY) {
      for (const locale of ["en", "es"] as const) {
        const onward = await termOnward(term, locale); // throws on a missing heading
        if (TERM_CHAPTER[term.term] === null) {
          // An anchor on every term link: that is what makes it a lookup, not a new place.
          expect(onward.lessonHref).toBe(`/learn/${term.section}#lesson-content`);
          expect(onward.chapter).toBeNull();
        } else {
          expect(onward.lessonHref).toMatch(/^\/learn\/[\w-]+#[\w-]+$/);
          expect(onward.chapter).toBeTruthy();
          expect(onward.chapter).not.toMatch(/^\d+\./);
        }
      }
    }
  });

  it("sends no term to a chapter that only lists notebooks, reading or goals", async () => {
    const LIST_ONLY = /^(hands-on exercises|references|setup|learning objectives|prerequisites|self-assessment|where this goes next)\b/i;
    for (const term of GLOSSARY) {
      const { chapter } = await termOnward(term, "en");
      expect([term.term, LIST_ONLY.test(chapter ?? "")]).toEqual([term.term, false]);
    }
    const zero = await termOnward(GLOSSARY.find((t) => t.term === "Zero matrix")!, "en");
    expect(zero.chapter).toBe("Matrices: adding, subtracting, scaling");
  });

  it("opens the playground on a circuit that parses, named for the term", async () => {
    for (const [name, src] of Object.entries(TERM_CIRCUIT)) {
      expect([name, parseProgram(src).error]).toEqual([name, undefined]);
      const onward = await termOnward(GLOSSARY.find((t) => t.term === name)!, "en");
      expect(decodeShareHash(new URL(onward.playgroundHref!, "https://x.test").hash)).toEqual({ name, src });
    }
  });

  it("gives the chapter its Spanish title and id for a Spanish reader", async () => {
    const onward = await termOnward(GLOSSARY.find((t) => t.term === "Measurement")!, "es");
    expect(onward.chapter).toMatch(/^Medición/);
    expect(onward.lessonHref).toMatch(/#medicin/);
  });
});
