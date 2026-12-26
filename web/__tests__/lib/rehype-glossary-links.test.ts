import type { Element, ElementContent, Root } from "hast";
import { MAX_LINKS_PER_CHAPTER, rehypeGlossaryLinks } from "@/lib/rehype-glossary-links";
import { getTermBySlug } from "@/lib/glossary";

const el = (tagName: string, children: ElementContent[] = [], properties = {}): Element => ({
  type: "element",
  tagName,
  properties,
  children,
});
const text = (value: string): ElementContent => ({ type: "text", value });
const p = (value: string) => el("p", [text(value)]);
const chapter = (...body: ElementContent[]) => el("lesson-chapter", [el("h2", [text("Bell pair and superposition")]), ...body]);

function run(children: Element[], dirName: string | undefined = "03-algorithms", locale: "en" | "es" = "en"): Root {
  const tree: Root = { type: "root", children };
  rehypeGlossaryLinks({ locale, dirName })(tree);
  return tree;
}
const rawText = (n: ElementContent | Root): string =>
  n.type === "text" ? n.value : "children" in n ? n.children.map((c) => rawText(c as ElementContent)).join("") : "";
function links(node: Root | Element, inside: string[] = []): Array<{ text: string; href: string; inside: string[] }> {
  return node.children.flatMap((c) => {
    if (c.type !== "element") return [];
    if (c.properties?.dataGlossaryTerm) return [{ text: rawText(c), href: String(c.properties.href), inside }];
    return links(c, [...inside, c.tagName]);
  });
}

describe("rehypeGlossaryLinks", () => {
  it("links the first mention of a term in a chapter, and only the first", () => {
    const tree = run([chapter(p("Prepare a superposition, then another superposition."), p("A superposition again."))]);
    expect(links(tree)).toEqual([{ text: "superposition", href: "/glossary/superposition", inside: ["lesson-chapter", "p"] }]);
    // Nothing is added to the text and nothing is lost.
    expect(rawText(tree)).toContain("Prepare a superposition, then another superposition.");
  });

  it("starts again in the next chapter: a reader may open only that one", () => {
    const tree = run([chapter(p("A superposition.")), chapter(p("A superposition."))]);
    expect(links(tree)).toHaveLength(2);
  });

  it("stops at the cap", () => {
    const tree = run([
      chapter(p("superposition, entanglement, Bell pair, Bloch sphere, Born rule, tensor product, inner product")),
    ]);
    expect(links(tree).map((l) => l.text)).toEqual(["superposition", "entanglement", "Bell pair", "Bloch sphere"]);
    expect(MAX_LINKS_PER_CHAPTER).toBe(4);
  });

  it("never links inside code, math, a heading, a link, a summary or a widget", () => {
    const word = () => text("superposition");
    const tree = run([
      chapter(
        el("p", [el("code", [word()])]),
        el("p", [el("span", [word()], { className: ["katex"] })]),
        el("math-display", [el("span", [el("span", [word()])], { className: ["katex-display"] })]),
        el("h3", [word()]),
        el("h4", [word()]),
        el("p", [el("a", [word()], { href: "https://example.org" })]),
        el("details", [el("summary", [word()])]),
        el("pre", [el("code", [text('{"prompt":"superposition"}')], { className: ["language-qcard"] })]),
        // A list of notebooks or further reading: the item has its own link.
        el("li", [el("a", [text("A video")], { href: "https://example.org" }), text(" on superposition")]),
      ),
    ]);
    expect(links(tree)).toEqual([]);
  });

  it("links inside emphasis, a list item, a quote and a table cell", () => {
    for (const tag of ["strong", "em", "li", "blockquote", "td"]) {
      expect(links(run([chapter(el(tag, [text("a superposition")]))]))).toHaveLength(1);
    }
  });

  it("leaves the title and the lede alone", () => {
    expect(links(run([el("h1", [text("superposition")]), p("A superposition.")]))).toEqual([]);
  });

  it("never links a term the lesson itself teaches", () => {
    const words = () => p("The Quantum Fourier Transform and Grover's search.");
    expect(links(run([chapter(words())], "03-algorithms"))).toEqual([]);
    expect(links(run([chapter(words())], "02-hardware")).map((l) => l.href)).toEqual([
      "/glossary/quantum-fourier-transform",
      "/glossary/grovers-algorithm",
    ]);
  });

  it("does not link part of a longer name that means something else", () => {
    // The algorithms lesson teaches amplitude amplification; amplitude damping is a noise channel.
    expect(links(run([chapter(p("Amplitude amplification helps."))]))).toEqual([]);
    expect(links(run([chapter(p("Amplitude damping corrupts an amplitude."))], "02-hardware"))).toEqual([
      expect.objectContaining({ text: "amplitude" }),
    ]);
    expect(links(run([chapter(p("Un vector unitario."))], "01-foundations", "es"))).toEqual([]);
  });

  it("matches whole words, plurals and either kind of dash, and an acronym only in capitals", () => {
    const one = (value: string, dir = "02-hardware") => links(run([chapter(p(value))], dir)).map((l) => l.text);
    expect(one("Two Bell pairs.")).toEqual(["Bell pairs"]);
    expect(one("The Deutsch-Jozsa algorithm.")).toEqual(["Deutsch-Jozsa algorithm"]);
    expect(one("A superpositional thing.")).toEqual([]);
    expect(one("Run VQE.")).toEqual(["VQE"]);
    expect(one("Run vqe.")).toEqual([]);
  });

  it("leaves the course's everyday words alone", () => {
    expect(links(run([chapter(p("Each qubit passes a gate in the circuit; the matrix acts, then a measurement."))]))).toEqual([]);
  });

  it("links the Spanish guide to the Spanish page, by the words that guide uses", () => {
    const tree = run([chapter(p("Una superposición y una puerta de fase; el VQE."))], "02-hardware", "es");
    expect(links(tree)).toEqual([
      expect.objectContaining({ text: "superposición", href: "/es/glossary/superposition" }),
      expect.objectContaining({ text: "puerta de fase", href: "/es/glossary/phase-gate" }),
      expect.objectContaining({ text: "VQE", href: "/es/glossary/variational-quantum-eigensolver" }),
    ]);
  });

  it("points only at pages that exist", () => {
    const tree = run([chapter(p("superposition, QPU, ansatz")), chapter(p("Bell state, VQE, unitary, COBYLA"))]);
    const found = links(tree);
    expect(found.length).toBeGreaterThan(4);
    for (const { href } of found) expect(getTermBySlug(href.replace("/glossary/", ""))).toBeDefined();
  });

  it("does nothing outside a lesson", () => {
    expect(links(run([chapter(p("A superposition."))], undefined))).toHaveLength(1);
    const tree: Root = { type: "root", children: [chapter(p("A superposition."))] };
    rehypeGlossaryLinks({ locale: "en" })(tree);
    expect(links(tree)).toEqual([]);
  });
});
