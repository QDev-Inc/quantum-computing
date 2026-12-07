/**
 * The Quantum Design System's monochrome code colours, as Monaco themes.
 *
 * Monaco takes literal hex strings and cannot read a CSS variable, so the
 * palette is read from the document's `--q-*` tokens when the themes are
 * defined. The fallbacks below are the same values, used only where there is
 * no stylesheet to read (tests, or a probe that throws);
 * __tests__/lib/editor-theme.test.ts asserts they match the token file.
 *
 * The scopes follow the system's code block: keywords in primary ink; strings,
 * numbers and literals one tier lighter, in secondary; comments italic in
 * tertiary, stepping to secondary in dark, where tertiary is under 4.5:1.
 * Everything else is body ink. No hue.
 */

export const PALETTE_FALLBACK = {
  "pure-white": "#FFFFFF",
  satin: "#0F1013",
  "gray-950": "#0B0E13",
  "gray-900": "#10141B",
  "gray-600": "#3A4452",
  "gray-500": "#56616F",
  "gray-400": "#7A8592",
  "gray-200": "#C9CFD6",
  "gray-50": "#F3F5F7",
} as const;

type PaletteKey = keyof typeof PALETTE_FALLBACK;

function readPalette(): Record<PaletteKey, string> {
  const out = { ...PALETTE_FALLBACK } as Record<PaletteKey, string>;
  try {
    const cs = getComputedStyle(document.documentElement);
    for (const key of Object.keys(out) as PaletteKey[]) {
      const v = cs.getPropertyValue(`--q-${key}`).trim();
      if (/^#[0-9a-fA-F]{6}$/.test(v)) out[key] = v;
    }
  } catch {
    // Keep the fallbacks.
  }
  return out;
}

export const EDITOR_THEME = { light: "qds-light", dark: "qds-dark" } as const;

interface ThemeSpec {
  base: "vs" | "vs-dark";
  inherit: boolean;
  rules: { token: string; foreground?: string; fontStyle?: string }[];
  colors: Record<string, string>;
}

const hex = (c: string) => c.replace("#", "");

function spec(
  base: ThemeSpec["base"],
  c: { ground: string; primary: string; body: string; secondary: string; comment: string }
): ThemeSpec {
  return {
    base,
    // Nothing is inherited from the stock theme, so no stock hue can reach a
    // scope this list does not name.
    inherit: false,
    rules: [
      { token: "", foreground: hex(c.body) },
      { token: "keyword", foreground: hex(c.primary) },
      { token: "type", foreground: hex(c.primary) },
      { token: "tag", foreground: hex(c.primary) },
      { token: "string", foreground: hex(c.secondary) },
      { token: "number", foreground: hex(c.secondary) },
      { token: "constant", foreground: hex(c.secondary) },
      { token: "regexp", foreground: hex(c.secondary) },
      { token: "comment", foreground: hex(c.comment), fontStyle: "italic" },
    ],
    colors: {
      "editor.background": c.ground,
      "editor.foreground": c.body,
      "editorCursor.foreground": c.primary,
      "editorLineNumber.foreground": c.comment,
      "editorLineNumber.activeForeground": c.primary,
      "editor.selectionBackground": `${c.primary}26`,
      "editor.inactiveSelectionBackground": `${c.primary}14`,
      "editor.lineHighlightBackground": `${c.primary}0A`,
      "editorIndentGuide.background1": `${c.primary}14`,
      "editorIndentGuide.activeBackground1": `${c.primary}3D`,
      // Bracket pairs are coloured by depth out of the box; every depth is ink.
      "editorBracketHighlight.foreground1": c.body,
      "editorBracketHighlight.foreground2": c.body,
      "editorBracketHighlight.foreground3": c.body,
      "editorBracketHighlight.foreground4": c.body,
      "editorBracketHighlight.foreground5": c.body,
      "editorBracketHighlight.foreground6": c.body,
      "editorBracketHighlight.unexpectedBracket.foreground": c.primary,
      "editorBracketMatch.background": `${c.primary}14`,
      "editorBracketMatch.border": `${c.primary}47`,
      "editorWidget.background": c.ground,
      "editorWidget.border": `${c.primary}1F`,
      "scrollbarSlider.background": `${c.primary}1F`,
      "scrollbarSlider.hoverBackground": `${c.primary}3D`,
      "scrollbarSlider.activeBackground": `${c.primary}47`,
      "editorOverviewRuler.border": `${c.primary}00`,
      focusBorder: c.primary,
    },
  };
}

/** The two theme definitions, built from the palette. */
export function editorThemes(palette: Record<PaletteKey, string> = readPalette()) {
  return {
    [EDITOR_THEME.light]: spec("vs", {
      ground: palette["pure-white"],
      primary: palette.satin,
      body: palette["gray-900"],
      secondary: palette["gray-600"],
      comment: palette["gray-500"],
    }),
    [EDITOR_THEME.dark]: spec("vs-dark", {
      ground: palette["gray-900"],
      primary: palette["gray-50"],
      body: palette["gray-200"],
      secondary: palette["gray-400"],
      comment: palette["gray-400"],
    }),
  };
}
