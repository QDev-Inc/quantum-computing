import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Repo-wide guard for neutral colour. The Quantum Design System allows semantic
 * tokens only: a text tier, a surface, a border or a wire, each of which
 * resolves per theme from src/styles/qds/colors.css. A raw palette utility
 * (`text-gray-500`, `bg-white`, `border-black/10`) names one fixed value, so
 * it is right in at most one theme and invisible to a token retune. That is
 * how the muted tier once shipped at 2.49:1 in light and 4.05:1 in dark.
 *
 * This sweeps ALL of src/components and src/app, comments excluded, and
 * allows none. The contrast of the tokens themselves is token-contrast.test.ts'
 * job.
 */

const SRC = join(__dirname, "../src");
const ROOTS = [join(SRC, "components"), join(SRC, "app")];
const GLOBALS = join(SRC, "app/globals.css");

// Any variant prefix, any property, any step, with or without an opacity.
const RAW_NEUTRAL =
  /(?<![\w-])(?:text|bg|border|divide|ring|fill|stroke|from|via|to|placeholder|decoration|outline)-(?:gray-\d+|white|black)\b/;

// Block comments, then line comments (a `//` after a colon is a URL).
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

test("globals.css defines .text-caption with the muted token", () => {
  // The caption tier is the --mut token, which is the system's secondary ink
  // (its contrast in both themes is pinned by token-contrast.test.ts). Still a
  // single shared utility.
  const css = readFileSync(GLOBALS, "utf8");
  expect(css).toContain(".text-caption");
  expect(css).toMatch(/\.text-caption\s*\{[^}]*var\(--mut\)/);
});

test("no raw grey, white or black utility anywhere in src/components or src/app", () => {
  const violations: string[] = [];
  for (const root of ROOTS) {
    for (const file of collectSourceFiles(root)) {
      const rel = file.slice(SRC.length + 1);
      stripComments(readFileSync(file, "utf8"))
        .split("\n")
        .forEach((line, i) => {
          if (RAW_NEUTRAL.test(line)) violations.push(`${rel}:${i + 1} ${line.trim()}`);
        });
    }
  }
  expect(violations).toEqual([]);
});
