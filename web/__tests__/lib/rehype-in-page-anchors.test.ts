import type { Element, ElementContent, Root } from "hast";
import { rehypeInPageAnchors, siteAnchor } from "@/lib/rehype-in-page-anchors";
import { extractHeadings } from "@/lib/extract-headings";

const a = (href: string): Element => ({ type: "element", tagName: "a", properties: { href }, children: [] });
const p = (children: ElementContent[]): Element => ({ type: "element", tagName: "p", properties: {}, children });

function run(children: ElementContent[]): Root {
  const tree: Root = { type: "root", children };
  rehypeInPageAnchors()(tree);
  return tree;
}

describe("siteAnchor", () => {
  it("maps GitHub's id for an accented heading to the id the site gives it", () => {
    const [heading] = extractHeadings("## Cuestionario de ubicación\n");
    expect(heading.slug).toBe("cuestionario-de-ubicacin");
    expect(siteAnchor("cuestionario-de-ubicación")).toBe(heading.slug);
  });

  it("decodes the percent-encoded form the markdown step produces", () => {
    expect(siteAnchor("cuestionario-de-ubicaci%C3%B3n")).toBe("cuestionario-de-ubicacin");
  });

  it("maps GitHub's doubled hyphen (from a dash in the heading) to the site's single one", () => {
    const [heading] = extractHeadings("## Bell states — entanglement\n");
    expect(siteAnchor("bell-states--entanglement")).toBe(heading.slug);
  });

  it("leaves a fragment that is already a site id, or any other ASCII id, as written", () => {
    for (const id of ["placement-quiz", "user-content-fn-1", "Section_A", "x-1"]) {
      expect(siteAnchor(id)).toBe(id);
    }
  });

  it("leaves a malformed escape alone rather than throwing", () => {
    expect(siteAnchor("bad%E0%A4%A")).toBe("bad%E0%A4%A");
  });
});

describe("rehypeInPageAnchors", () => {
  it("points a guide's in-page link at the site's heading id, however deep it sits", () => {
    const tree = run([p([a("#cuestionario-de-ubicaci%C3%B3n")])]);
    const link = (tree.children[0] as Element).children[0] as Element;
    expect(link.properties.href).toBe("#cuestionario-de-ubicacin");
  });

  it("does not touch links that leave the page", () => {
    const tree = run([a("https://example.org/ubicación#sección"), a("/learn/00-prereqs#placement-quiz")]);
    expect((tree.children[0] as Element).properties.href).toBe("https://example.org/ubicación#sección");
    expect((tree.children[1] as Element).properties.href).toBe("/learn/00-prereqs#placement-quiz");
  });
});
