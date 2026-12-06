import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveToken } from "../_support/qds-tokens";

/**
 * Binds layout.tsx's viewport.themeColor to the token system. The themeColor
 * hexes are the one palette literal that ships straight to browser chrome
 * (mobile toolbar/status bar) with no CSS in between — during the olive era
 * they were hand-rendered from the surface tokens and nothing would have
 * flagged them if a retune left them behind. This suite re-derives them:
 * each entry must equal the --surface-base of its theme, byte-for-byte.
 */

const layout = readFileSync(join(__dirname, "../../src/app/layout.tsx"), "utf8");

// --surface-base is the app's name for the system's canvas; resolve it through
// the design system's token file for each theme.
function surfaceBase(theme: "light" | "dark"): string {
  return resolveToken("surface-base", theme).toLowerCase();
}

function themeColor(scheme: "light" | "dark"): string {
  const m = layout.match(
    new RegExp(
      String.raw`prefers-color-scheme:\s*${scheme}\)",\s*color:\s*"(#[0-9a-fA-F]{6})"`
    )
  );
  if (!m) throw new Error(`themeColor entry for ${scheme} not found`);
  return m[1].toLowerCase();
}

test("light themeColor is the light --surface-base", () => {
  expect(themeColor("light")).toBe(surfaceBase("light"));
});

test("dark themeColor is the dark --surface-base", () => {
  expect(themeColor("dark")).toBe(surfaceBase("dark"));
});
