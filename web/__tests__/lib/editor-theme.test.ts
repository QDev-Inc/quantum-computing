import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EDITOR_THEME, PALETTE_FALLBACK, editorThemes } from "@/lib/editor-theme";

/**
 * The code editor takes literal hex colours, so its palette is the one place
 * outside the token files where the design system's values are written down.
 * This binds that copy to the token file, and checks the themes carry no hue.
 */

const tokens = readFileSync(join(__dirname, "../../src/styles/qds/colors.css"), "utf8");

function token(name: string): string {
  const m = tokens.match(new RegExp(`--q-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`--q-${name} not found in colors.css`);
  return m[1].toUpperCase();
}

test("every fallback colour equals the design system's token", () => {
  for (const [name, value] of Object.entries(PALETTE_FALLBACK)) {
    expect(value.toUpperCase()).toBe(token(name));
  }
});

test("both themes are defined and inherit nothing from a stock theme", () => {
  const themes = editorThemes(PALETTE_FALLBACK);
  expect(Object.keys(themes).sort()).toEqual([EDITOR_THEME.dark, EDITOR_THEME.light].sort());
  for (const theme of Object.values(themes)) expect(theme.inherit).toBe(false);
});

test("every colour in both themes comes from the palette", () => {
  const palette = new Set(Object.values(PALETTE_FALLBACK).map((v) => v.replace("#", "").toUpperCase()));
  for (const theme of Object.values(editorThemes(PALETTE_FALLBACK))) {
    for (const rule of theme.rules) {
      if (rule.foreground) expect(palette.has(rule.foreground.toUpperCase())).toBe(true);
    }
    for (const value of Object.values(theme.colors)) {
      // A workbench colour is a palette colour, optionally with an alpha byte.
      expect(palette.has(value.replace("#", "").slice(0, 6).toUpperCase())).toBe(true);
    }
  }
});

test("comments are italic, as in the design system's code block", () => {
  for (const theme of Object.values(editorThemes(PALETTE_FALLBACK))) {
    expect(theme.rules.find((r) => r.token === "comment")?.fontStyle).toBe("italic");
  }
});
