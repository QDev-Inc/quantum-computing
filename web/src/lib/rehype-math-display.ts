import type { Element, Root } from "hast";

/** The element name a display equation is given, mapped to <MathDisplay> by the renderer. */
export const MATH_DISPLAY_TAG = "math-display";

/**
 * Hands each display equation to a component.
 *
 * rehype-katex renders `$$…$$` as `<span class="katex-display">`, and KaTeX
 * sets its content `white-space: nowrap`, so an equation wider than the
 * column scrolls inside that span (globals.css). A scroll box nobody can
 * focus is closed to a keyboard: the hidden half of a wide equation could be
 * reached with a finger and with nothing else. Renaming the span lets the
 * renderer mount <MathDisplay>, which measures the box and, where it really
 * overflows, makes it a labelled, focusable scroll region, the same treatment
 * tables and code blocks get.
 *
 * Runs after rehype-katex. The class stays, so KaTeX's own stylesheet still
 * applies to the element.
 */
export function rehypeMathDisplay() {
  return (tree: Root) => {
    const walk = (parent: Root | Element) => {
      for (const child of parent.children) {
        if (child.type !== "element") continue;
        const cls = child.properties?.className;
        if (child.tagName === "span" && Array.isArray(cls) && cls.includes("katex-display")) {
          child.tagName = MATH_DISPLAY_TAG;
          continue; // an equation holds no other equation
        }
        walk(child);
      }
    };
    walk(tree);
  };
}
