/**
 * A full-bleed layer (`absolute inset-0`) hit-tests across its entire box, so
 * unless it opts out of pointer events it can sit on top of the head's own
 * actions and swallow every click. That happened once: "Sign up free",
 * "Sign in" and "Explore the curriculum" all became unclickable at md+ widths.
 *
 * The head has no such layer today (its grid was removed on 2026-12-08). jsdom
 * cannot hit-test, and a screenshot test would not catch it either, so this
 * reads the source and pins the contract for any layer that comes back.
 */

import { readFileSync } from "fs";
import { join } from "path";

const SOURCE = readFileSync(join(__dirname, "../../../src/components/welcome/hero.tsx"), "utf8");

describe("the welcome head keeps its controls clickable", () => {
  it("keeps any full-bleed layer out of pointer events and away from assistive technology", () => {
    const layers = [...SOURCE.matchAll(/<div([^>]*absolute inset-0[^>]*)>/g)].map((m) => m[1]);
    for (const attrs of layers) {
      expect(attrs).toContain("pointer-events-none");
      expect(attrs).toContain('aria-hidden="true"');
    }
  });

  it("draws no grid", () => {
    expect(SOURCE).not.toMatch(/bg-grid/);
  });
});
