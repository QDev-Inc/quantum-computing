import type { Element, ElementContent, Root } from "hast";
import { rehypeNotebookLinks } from "@/lib/rehype-notebook-links";

const el = (tagName: string, children: ElementContent[] = [], properties = {}): Element => ({
  type: "element",
  tagName,
  properties,
  children,
});
const text = (value: string): ElementContent => ({ type: "text", value });
const code = (value: string) => el("code", [text(value)]);

function run(children: ElementContent[], dirName?: string): Root {
  const tree: Root = { type: "root", children };
  rehypeNotebookLinks({ dirName })(tree);
  return tree;
}

describe("rehypeNotebookLinks", () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_GITHUB_REPO;
  });

  it("turns a Hands-On list's notebook path into a link that opens it", () => {
    // `1. **`notebooks/03-qft.ipynb`** — Build the QFT…` renders as li > strong > code.
    const tree = run([el("li", [el("strong", [code("notebooks/03-qft.ipynb")]), text(" — Build the QFT")])], "03-algorithms");
    const strong = (tree.children[0] as Element).children[0] as Element;
    const link = strong.children[0] as Element;
    expect(link.tagName).toBe("a");
    expect(link.properties).toMatchObject({
      href: `/lab/lab/index.html?path=${encodeURIComponent("03-algorithms/notebooks/03-qft.ipynb")}`,
      target: "_blank",
      dataNotebookLink: "run",
    });
    // The code span is kept inside the link, so it still reads as a path.
    expect((link.children[0] as Element).tagName).toBe("code");
  });

  it("sends a notebook that does not run in the browser to GitHub, as its card does", () => {
    const tree = run([el("p", [code("notebooks/04-quera-analog.ipynb")])], "02-hardware");
    const link = (tree.children[0] as Element).children[0] as Element;
    expect(link.properties).toMatchObject({
      href: "https://github.com/QDev-Inc/quantum-computing/blob/main/02-hardware/notebooks/04-quera-analog.ipynb",
      dataNotebookLink: "github",
    });
  });

  it("leaves code blocks, unknown notebooks and other code alone", () => {
    const fenced = el("pre", [code("notebooks/03-qft.ipynb")]);
    const tree = run(
      [
        fenced,
        el("p", [code("notebooks/99-not-shipped.ipynb")]),
        el("p", [code("scripts/variational_utils.py")]),
        el("p", [el("a", [code("notebooks/03-qft.ipynb")], { href: "https://example.com" })]),
      ],
      "03-algorithms"
    );
    expect(tree.children[0]).toBe(fenced);
    expect(((tree.children[0] as Element).children[0] as Element).tagName).toBe("code");
    for (const i of [1, 2]) {
      expect(((tree.children[i] as Element).children[0] as Element).tagName).toBe("code");
    }
    // Already a link: not wrapped in a second one.
    const existing = (tree.children[3] as Element).children[0] as Element;
    expect(existing.properties).toEqual({ href: "https://example.com" });
  });

  it("points a guide's markdown link to a notebook file where the card points", () => {
    // `[Linear Equations](notebooks/01-linear-equations.ipynb)` opens the file on
    // GitHub; on the site it opens the notebook.
    const tree = run(
      [el("p", [el("a", [text("Linear Equations")], { href: "notebooks/01-linear-equations.ipynb" })])],
      "00-linear-algebra"
    );
    const link = (tree.children[0] as Element).children[0] as Element;
    expect(link.properties).toMatchObject({
      href: `/lab/lab/index.html?path=${encodeURIComponent("00-linear-algebra/notebooks/01-linear-equations.ipynb")}`,
      target: "_blank",
      dataNotebookLink: "run",
    });
    expect(link.children).toEqual([text("Linear Equations")]);
  });

  it("does nothing without a section to resolve against", () => {
    const tree = run([el("p", [code("notebooks/03-qft.ipynb")])]);
    expect(((tree.children[0] as Element).children[0] as Element).tagName).toBe("code");
  });
});
