import type { Element, ElementContent, Root } from "hast";
import { MATH_DISPLAY_TAG, rehypeMathDisplay } from "@/lib/rehype-math-display";

const el = (tagName: string, className: string[] | undefined, children: ElementContent[] = []): Element => ({
  type: "element",
  tagName,
  properties: className ? { className } : {},
  children,
});

function run(children: ElementContent[]): Root {
  const tree: Root = { type: "root", children };
  rehypeMathDisplay()(tree);
  return tree;
}

describe("rehypeMathDisplay", () => {
  it("renames a display equation and keeps KaTeX's class on it", () => {
    // What rehype-katex emits for `$$…$$`: p > span.katex-display > span.katex.
    const tree = run([el("p", undefined, [el("span", ["katex-display"], [el("span", ["katex"])])])]);
    const display = (tree.children[0] as Element).children[0] as Element;
    expect(display.tagName).toBe(MATH_DISPLAY_TAG);
    expect(display.properties.className).toEqual(["katex-display"]);
    expect((display.children[0] as Element).tagName).toBe("span");
  });

  it("leaves inline math alone", () => {
    const tree = run([el("p", undefined, [el("span", ["katex"], [el("span", ["katex-html"])])])]);
    expect(JSON.stringify(tree)).not.toContain(MATH_DISPLAY_TAG);
  });

  it("finds an equation nested in a list or a chapter", () => {
    const tree = run([
      el("lesson-chapter", undefined, [el("ul", undefined, [el("li", undefined, [el("span", ["katex-display"])])])]),
    ]);
    expect(JSON.stringify(tree)).toContain(`"tagName":"${MATH_DISPLAY_TAG}"`);
  });
});
