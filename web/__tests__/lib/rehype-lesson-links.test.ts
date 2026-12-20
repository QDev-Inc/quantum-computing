import type { Element, ElementContent, Root } from "hast";
import { rehypeLessonLinks } from "@/lib/rehype-lesson-links";
import { sectionName } from "@/lib/lesson-links";
import { getManifestSections } from "@/lib/manifest";
import { en } from "@/i18n/locales/en";
import { es } from "@/i18n/locales/es";

const el = (tagName: string, children: ElementContent[] = [], properties = {}): Element => ({
  type: "element",
  tagName,
  properties,
  children,
});
const text = (value: string): ElementContent => ({ type: "text", value });
const code = (value: string) => el("code", [text(value)]);

function run(children: ElementContent[], options: Parameters<typeof rehypeLessonLinks>[0] = {}): Root {
  const tree: Root = { type: "root", children };
  rehypeLessonLinks(options)(tree);
  return tree;
}
const first = (tree: Root) => (tree.children[0] as Element).children[0] as Element;

describe("sectionName", () => {
  it("is the localised title up to the colon", () => {
    expect(sectionName("00-prereqs", "x")).toBe("Prerequisites");
    expect(sectionName("00-prereqs", "x", "es")).toBe("Prerrequisitos");
    expect(sectionName("00-linear-algebra", "x", "es")).toBe("Álgebra lineal");
  });

  it("is the whole title when it has no subtitle", () => {
    expect(sectionName("01-foundations", "x")).toBe("Quantum Computing Foundations");
    expect(sectionName("05-quantum-chemistry", "x", "es")).toBe("Química cuántica y bioquímica");
  });

  it("falls back to the manifest title for a section with no translation yet", () => {
    expect(sectionName("09-new-thing", "A New Thing: and its subtitle")).toBe("A New Thing");
  });

  it("opens the title the sidebar shows, for every section in both languages", () => {
    for (const s of getManifestSections()) {
      for (const [locale, dict] of [["en", en], ["es", es]] as const) {
        const title = (dict.sections as Record<string, { title: string }>)[s.slug].title;
        const name = sectionName(s.slug, s.title, locale);
        expect(title.startsWith(name)).toBe(true);
        expect(name).not.toMatch(/\d/);
      }
    }
  });
});

describe("rehypeLessonLinks", () => {
  it("turns a folder name in inline code into a link named after the section", () => {
    const tree = run([el("p", [text("Those come later in "), code("02-hardware"), text(".")])], {
      dirName: "00-prereqs",
    });
    const link = (tree.children[0] as Element).children[1] as Element;
    expect(link.tagName).toBe("a");
    expect(link.properties).toEqual({ href: "/learn/02-hardware" });
    expect(link.children).toEqual([text("Quantum Hardware on Amazon Braket")]);
  });

  it("names the section in the guide's language", () => {
    const tree = run([el("p", [code("00-prereqs")])], { locale: "es", dirName: "01-foundations" });
    expect(first(tree).children).toEqual([text("Prerrequisitos")]);
    expect(first(tree).properties).toEqual({ href: "/learn/00-prereqs" });
  });

  it("reaches a code span inside emphasis", () => {
    // `The next module, **`02-hardware`**, leaves…` renders as p > strong > code.
    const tree = run([el("p", [el("strong", [code("02-hardware")])])], { dirName: "01-foundations" });
    const strong = first(tree);
    expect((strong.children[0] as Element).tagName).toBe("a");
  });

  it("gives a guide link whose text is the folder name the section's name", () => {
    // `[01-foundations](../01-foundations/GUIDE.md)`: the 00-prereqs intro's
    // "skip to 01-foundations", where the sidebar's 01 is Prerequisites itself.
    const tree = run(
      [el("p", [el("a", [text("01-foundations")], { href: "../01-foundations/GUIDE.md" })])],
      { dirName: "00-prereqs" },
    );
    const link = first(tree);
    expect(link.properties?.href).toBe("/learn/01-foundations");
    expect(link.children).toEqual([text("Quantum Computing Foundations")]);
  });

  it("does the same when the folder name in the link is inline code, and keeps the anchor", () => {
    const tree = run(
      [el("p", [el("a", [code("00-linear-algebra")], { href: "../00-linear-algebra/GUIDE.es.md#conceptos" })])],
      { locale: "es" },
    );
    const link = first(tree);
    expect(link.properties?.href).toBe("/learn/00-linear-algebra#conceptos");
    expect(link.children).toEqual([text("Álgebra lineal")]);
  });

  it("keeps the words an author gave a guide link", () => {
    const tree = run([
      el("p", [el("a", [text("the previous lesson")], { href: "../00-prereqs/GUIDE.md" })]),
    ]);
    const link = first(tree);
    expect(link.children).toEqual([text("the previous lesson")]);
    expect(link.properties?.href).toBe("/learn/00-prereqs");
  });

  it("names the lesson the reader is in without linking it to itself", () => {
    const tree = run([el("p", [code("03-algorithms")])], { dirName: "03-algorithms" });
    expect((tree.children[0] as Element).children).toEqual([text("Quantum Algorithms")]);
  });

  it("leaves every other code span and link alone", () => {
    const children = [
      el("p", [
        code("06-hybrid-jobs/scripts/"),
        code("notebooks/01-qubits.ipynb"),
        code("99-not-a-section"),
        code("make setup"),
        el("a", [text("arXiv")], { href: "https://arxiv.org/abs/1411.4028" }),
        el("a", [text("01-foundations")], { href: "#summary" }),
      ]),
    ];
    const before = JSON.stringify(children);
    const tree = run(children, { dirName: "00-prereqs" });
    expect(JSON.stringify(tree.children)).toBe(before);
  });

  it("never rewrites a fenced code block", () => {
    const children = [el("pre", [code("01-foundations")])];
    const tree = run(children);
    expect(((tree.children[0] as Element).children[0] as Element).tagName).toBe("code");
  });
});
