import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Guards the two CSS invariants CodeBlock's behaviour silently depends on. Both
 * were broken in the shipped export and neither was visible to any component
 * test, because jsdom applies no stylesheets at all: the components rendered the
 * right markup while the cascade quietly did something else.
 *
 * 1. THE <pre> MUST BE THE SOLE HORIZONTAL SCROLLER. highlight.js's stock themes
 *    ship `pre code.hljs { display:block; overflow-x:auto; padding:1em }`. If a
 *    rule like that is live, the <code> child absorbs the overflow and the <pre> never overflows —
 *    so CodeBlock's measurement (which gates the WCAG 2.1.1 / 1.4.10 keyboard
 *    scroll-region exposure) reads a permanent false and no wide fence is ever
 *    focusable or labelled. Measured on the shipped export at a 380px viewport:
 *    pre.scrollWidth 344 === pre.clientWidth 344, while the child code reported
 *    scrollWidth 582 vs clientWidth 312 and was the element that scrolled; the
 *    pre reported role=null and tabindex=null.
 *
 * 2. THE FENCE RECIPE LIVES IN ONE PLACE. A hand-written `.prose pre` rule in
 *    globals.css carried no not-prose exclusion (that guard only ships on
 *    @tailwindcss/typography's own `:where(...)` selectors), so it reached
 *    CodeBlock's inner <pre> straight through the not-prose wrapper and painted
 *    a second background, border and radius on every fence of every lesson.
 */

const SRC = join(__dirname, "../src");
const THEME_CSS = join(SRC, "components/code-block-theme.css");
const GLOBALS = join(SRC, "app/globals.css");
const CODE_BLOCK = join(SRC, "components/code-block.tsx");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("the <pre> owns the fence's horizontal overflow", () => {
  it("code-block-theme.css keeps the <code> from scrolling or padding itself", () => {
    const css = stripComments(readFileSync(THEME_CSS, "utf8"));
    const resetMatch = css.match(/pre\s+code\.hljs\s*\{[^}]*\}/);
    expect(resetMatch).not.toBeNull();
    expect(resetMatch![0]).toMatch(/overflow:\s*visible/);
    // The other two box rules the fence chrome owns instead.
    expect(resetMatch![0]).toMatch(/padding:\s*0/);
    expect(resetMatch![0]).toMatch(/background:\s*transparent/);
  });

  it("imports no vendor theme, so no stock box rule or hue can come back", () => {
    // The syntax tokens are the design system's monochrome set, written out in
    // code-block-theme.css. A stock highlight.js theme would bring both a box
    // rule that makes the <code> the scroller and a palette of hues.
    const css = stripComments(readFileSync(THEME_CSS, "utf8"));
    expect(css).not.toMatch(/@import/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|oklch\(|hsl\(/);
  });

  it("the theme is route-scoped to code-block.tsx, not the global sheet", () => {
    // It keeps the theme off the exported pages that render no fences at all.
    expect(readFileSync(CODE_BLOCK, "utf8")).toContain('import "./code-block-theme.css"');
    expect(stripComments(readFileSync(GLOBALS, "utf8"))).not.toContain("highlight.js/styles");
  });
});

describe("the code block recipe is not duplicated in globals.css", () => {
  const globals = stripComments(readFileSync(GLOBALS, "utf8"));

  it("has no `.prose pre` block recipe", () => {
    // `.prose pre ::selection` is a different rule and stays.
    expect(globals).not.toMatch(/\.prose\s+pre\s*\{/);
  });

  it("has no `.prose pre code` color rule", () => {
    expect(globals).not.toMatch(/\.prose\s+pre\s+code\s*\{/);
  });
});
