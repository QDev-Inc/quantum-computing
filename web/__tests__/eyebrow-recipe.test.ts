import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Pins the .eyebrow recipe's geometry and colours in globals.css.
 *
 * The micro-label tier's typography lives in this single recipe, which makes
 * globals.css the one point of failure: the component tests assert only that
 * elements carry the class, so nothing element-level would fail if the recipe
 * itself lost its tracking, size or case. This suite parses the rule out of
 * the stylesheet so the recipe cannot be retuned or deleted silently.
 *
 * The recipe is the Quantum Design System's eyebrow: its composite type token
 * (11px Sora medium), the caps tracking token, uppercase, tertiary ink.
 */

const css = readFileSync(join(__dirname, "../src/app/globals.css"), "utf8")
  // Strip comments so prose mentioning the class can never confuse the parser.
  .replace(/\/\*[\s\S]*?\*\//g, "");

function rule(selector: string): string {
  const re = new RegExp(
    selector.replace(/[.\\]/g, (c) => "\\" + c) + String.raw`\s*\{([^}]*)\}`
  );
  const m = css.match(re);
  if (!m) throw new Error(`rule not found: ${selector}`);
  return m[1];
}

test(".eyebrow carries the system's eyebrow geometry", () => {
  const body = rule(".eyebrow");
  expect(body).toMatch(/font:\s*var\(--type-eyebrow\)/);
  expect(body).toMatch(/letter-spacing:\s*var\(--tracking-caps\)/);
  expect(body).toMatch(/text-transform:\s*uppercase/);
});

test(".eyebrow is tertiary ink in light and secondary in dark, where tertiary is under AA", () => {
  expect(rule(".eyebrow")).toMatch(/color:\s*var\(--text-tertiary\)/);
  expect(rule(".dark .eyebrow")).toMatch(/color:\s*var\(--text-secondary\)/);
});

test("the tone modifiers restate colour only; geometry lives in .eyebrow alone", () => {
  for (const mod of [".eyebrow-warm", ".eyebrow-mut"]) {
    const body = rule(mod);
    expect(body).toMatch(/color:/);
    // A modifier that grew its own typography would let callers drop the
    // base class without any test noticing. Keep them colour-only.
    expect(body).not.toMatch(/font|letter-spacing|text-transform/);
  }
  expect(rule(".eyebrow-mut")).toMatch(/color:\s*var\(--text-secondary\)/);
  expect(rule(".eyebrow-warm")).toMatch(/color:\s*var\(--text-primary\)/);
});
