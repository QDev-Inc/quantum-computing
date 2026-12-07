import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  resolveToken,
  tokenContrast,
  tokenMap,
  type Theme,
} from "./_support/qds-tokens";

/**
 * Computed WCAG guard for the token system.
 *
 * The colours are the Quantum Design System's (src/styles/qds/colors.css, a
 * verbatim copy) plus the app's own names for them in globals.css. The other
 * guards are class-string greps and never evaluate a colour VALUE, so a
 * retuned token could break AA in one theme while they stay green. This suite
 * resolves each token to a colour, composites it if it is translucent, and
 * computes real WCAG contrast for every pairing the app relies on, in BOTH
 * themes.
 *
 * Thresholds are WCAG levels only: 4.5:1 (AA text), 7:1 (AAA text), 3:1
 * (non-text and focus indicators). Never assert below the WCAG floor to make
 * a value pass: if the system's tokens are updated and a pairing fails here,
 * re-route the usage to a tier that passes.
 */

const THEMES: Theme[] = ["light", "dark"];
// The grounds text sits on: the canvas, a card, and a raised surface.
const SURFACES = ["bg-canvas", "surface-card", "bg-raised"] as const;

describe.each(THEMES)("%s theme token contrast", (theme) => {
  it.each(SURFACES)("primary and body ink are AAA on --%s", (s) => {
    expect(tokenContrast("text-primary", s, theme)).toBeGreaterThanOrEqual(7);
    expect(tokenContrast("text-body", s, theme)).toBeGreaterThanOrEqual(7);
  });

  it.each(SURFACES)("secondary ink (--mut, the caption tier) is AA on --%s", (s) => {
    expect(tokenContrast("text-secondary", s, theme)).toBeGreaterThanOrEqual(4.5);
    // The app's names for the same tiers must resolve to them.
    expect(resolveToken("mut", theme)).toBe(resolveToken("text-secondary", theme));
    expect(resolveToken("ink", theme)).toBe(resolveToken("text-body", theme));
  });

  it("the ink fill carries AAA text (primary button, selected chip)", () => {
    expect(tokenContrast("text-on-accent", "accent", theme)).toBeGreaterThanOrEqual(7);
    expect(resolveToken("btn-fill", theme)).toBe(resolveToken("accent", theme));
    expect(resolveToken("btn-ink", theme)).toBe(resolveToken("text-on-accent", theme));
  });

  it.each(SURFACES)("the focus ring clears the 3:1 non-text floor on --%s", (s) => {
    expect(tokenContrast("border-focus", s, theme)).toBeGreaterThanOrEqual(3);
    expect(resolveToken("focus", theme)).toBe(resolveToken("border-focus", theme));
  });

  it.each(SURFACES)("status text is AA on --%s without relying on hue", (s) => {
    // Status is tonal: caution reads in --status-warn (the app's --warm),
    // failure and success in --status-err and --status-ok. Each needs a label or an icon
    // beside it, and each must be legible as text.
    for (const t of ["warm", "status-err", "status-ok"]) {
      expect(tokenContrast(t, s, theme)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("a data bar's ink fill stands 3:1 off its track", () => {
    expect(tokenContrast("accent", "track", theme)).toBeGreaterThanOrEqual(3);
    expect(resolveToken("bar-fill", theme)).toBe(resolveToken("accent", theme));
  });
});

describe("the tertiary tier", () => {
  // Tertiary ink is AA in light and under 4.5:1 in dark, which the design
  // system records. Text that uses it must step to secondary in dark.
  it("is AA text on the light canvas", () => {
    expect(tokenContrast("text-tertiary", "bg-canvas", "light")).toBeGreaterThanOrEqual(4.5);
  });

  it("is under AA on the dark canvas, so the eyebrow steps to secondary there", () => {
    expect(tokenContrast("text-tertiary", "bg-canvas", "dark")).toBeLessThan(4.5);
    const css = readFileSync(join(__dirname, "../src/app/globals.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      ""
    );
    expect(css).toMatch(/\.dark \.eyebrow\s*\{[^}]*color:\s*var\(--text-secondary\)/);
  });
});

describe("the hue-free phase scale", () => {
  // Relative phase is grey steps with ink marking zero phase. The symmetry
  // (a phase and its conjugate share a value) is carried in the token VALUES
  // so consumer index math stays trivial.
  it.each(THEMES)("%s theme defines --phase-0..7 symmetrically", (theme) => {
    const map = tokenMap(theme);
    for (let k = 0; k <= 7; k++) expect(map[`phase-${k}`]).toBeDefined();
    for (let k = 1; k <= 3; k++) {
      expect(map[`phase-${k}`]).toBe(map[`phase-${8 - k}`]);
    }
  });

  it.each(THEMES)("%s theme draws every step from the system's grey ramp", (theme) => {
    const map = tokenMap(theme);
    for (let k = 0; k <= 7; k++) {
      expect(map[`phase-${k}`]).toMatch(/^var\(--q-(gray-\d+|satin)\)$/);
    }
  });

  it.each(THEMES)("%s theme marks zero phase with the strongest step", (theme) => {
    const zero = tokenContrast("phase-0", "bg-canvas", theme);
    for (let k = 1; k <= 7; k++) {
      expect(zero).toBeGreaterThan(tokenContrast(`phase-${k}`, "bg-canvas", theme));
    }
  });
});

describe("the system is monochrome", () => {
  it("globals.css declares no hue of its own", () => {
    const css = readFileSync(join(__dirname, "../src/app/globals.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      ""
    );
    // One literal is allowed: the pinned near-black of the modal backdrop,
    // and the transparent shadow that stands for "no elevation".
    const literals = css.match(/#[0-9a-fA-F]{3,8}\b|oklch\([^)]*\)|hsl\([^)]*\)|rgba?\([^)]*\)/g) ?? [];
    expect([...new Set(literals)].sort()).toEqual(["#0000", "#07090c"]);
  });

  it("the app's status and accent names resolve to the system's tonal tokens", () => {
    for (const theme of THEMES) {
      expect(resolveToken("warm", theme)).toBe(resolveToken("status-warn", theme));
      expect(resolveToken("accent", theme)).toBe(resolveToken("text-primary", theme));
    }
  });
});

describe("parser sanity", () => {
  it("resolves the two themes to different canvases", () => {
    expect(resolveToken("bg-canvas", "light").toLowerCase()).toBe("#ffffff");
    expect(resolveToken("bg-canvas", "dark").toLowerCase()).toBe("#0b0e13");
  });

  it("found every app token this suite asserts on, in both themes", () => {
    for (const theme of THEMES) {
      const map = tokenMap(theme);
      for (const t of [
        "surface-base",
        "surface-1",
        "surface-2",
        "ink",
        "mut",
        "bd",
        "bd-2",
        "field",
        "focus",
        "btn-ink",
        "btn-fill",
        "btn-fill-hover",
        "warm",
        "bar-fill",
      ]) {
        expect(map[t]).toBeDefined();
      }
    }
  });
});
