import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Resolves the Quantum Design System's colour tokens per theme, straight from
 * the verbatim token file (src/styles/qds/colors.css) plus the app's own
 * bridge tokens in globals.css, so a test can ask "what colour is --mut in
 * dark" and get a hex.
 *
 * The system's root block is the dark theme; `[data-theme="light"]` overrides
 * it for light. globals.css follows the same shape for the names it adds.
 */

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const COLORS = strip(
  readFileSync(join(__dirname, "../../src/styles/qds/colors.css"), "utf8")
);
const GLOBALS = strip(
  readFileSync(join(__dirname, "../../src/app/globals.css"), "utf8")
);

function declarations(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    out[m[1]] = m[2].trim();
  }
  return out;
}

/** Every declaration block for a selector, merged in source order. */
function blocks(css: string, selector: string): Record<string, string> {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[\\s}])${esc}\\s*\\{([^}]*)\\}`, "g");
  let out: Record<string, string> = {};
  for (const m of css.matchAll(re)) out = { ...out, ...declarations(m[1]) };
  return out;
}

export type Theme = "light" | "dark";

/** The raw (unresolved) token map for a theme. */
export function tokenMap(theme: Theme): Record<string, string> {
  const dark = { ...blocks(COLORS, ":root"), ...blocks(GLOBALS, ":root") };
  if (theme === "dark") return dark;
  return {
    ...dark,
    ...blocks(COLORS, '[data-theme="light"]'),
    ...blocks(GLOBALS, '[data-theme="light"]'),
  };
}

/** Follows var() references until a literal remains. */
export function resolveToken(name: string, theme: Theme): string {
  const map = tokenMap(theme);
  let value = map[name];
  if (value === undefined) throw new Error(`token --${name} is not defined (${theme})`);
  for (let i = 0; i < 12; i++) {
    const ref = value.match(/^var\(--([\w-]+)\)$/);
    if (!ref) return value;
    const next = map[ref[1]];
    if (next === undefined) throw new Error(`--${name} refers to undefined --${ref[1]} (${theme})`);
    value = next;
  }
  throw new Error(`--${name} did not resolve (${theme})`);
}

export type Rgba = [number, number, number, number];

/** Parses #rgb, #rrggbb and rgba(r,g,b,a). */
export function parseColor(value: string): Rgba {
  const v = value.trim().toLowerCase();
  const hex = v.match(/^#([0-9a-f]{6})$/);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = v.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (rgba) {
    return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] === undefined ? 1 : Number(rgba[4])];
  }
  throw new Error(`cannot parse colour "${value}"`);
}

/** Composites a possibly translucent colour over an opaque ground. */
export function over(fg: Rgba, bg: Rgba): Rgba {
  const a = fg[3];
  return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a)).concat(1) as Rgba;
}

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two opaque colours. */
export function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Contrast of token `fg` on token `bg`, with `fg` composited if translucent. */
export function tokenContrast(fg: string, bg: string, theme: Theme): number {
  const ground = parseColor(resolveToken(bg, theme));
  return contrast(over(parseColor(resolveToken(fg, theme)), ground), ground);
}
