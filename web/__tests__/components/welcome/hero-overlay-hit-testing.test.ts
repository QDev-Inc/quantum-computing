/**
 * The welcome head lays the design system's measurement grid over its whole
 * box (`absolute inset-0`). A full-bleed layer hit-tests across its entire
 * box, so unless it opts out of pointer events it can sit on top of the head's
 * own actions and swallow every click. That happened once, with an earlier
 * full-bleed layer: "Sign up free", "Sign in" and "Explore the curriculum" all
 * became unclickable at md+ widths.
 *
 * jsdom cannot hit-test, and a screenshot test would not catch it either, so
 * this reads the source and pins the contract: every full-bleed layer in the
 * head is pointer-events-none.
 */

import { readFileSync } from "fs";
import { join } from "path";

const SOURCE = readFileSync(join(__dirname, "../../../src/components/welcome/hero.tsx"), "utf8");

describe("the welcome head's ornament does not swallow its own controls", () => {
  it("keeps every full-bleed layer out of pointer events", () => {
    const layers = [...SOURCE.matchAll(/className="([^"]*absolute inset-0[^"]*)"/g)].map((m) => m[1]);
    expect(layers.length).toBeGreaterThan(0);
    for (const cls of layers) {
      expect(cls).toContain("pointer-events-none");
    }
  });

  it("hides the ornament from assistive technology", () => {
    expect(SOURCE).toMatch(/aria-hidden="true"\s+className="[^"]*absolute inset-0/);
  });
});
