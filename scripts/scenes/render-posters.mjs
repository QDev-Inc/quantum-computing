// Renders the stills that stand in for the welcome page's two 3D figures until
// three.js has loaded (and for good where there is no script or no WebGL):
// web/public/welcome/fridge.webp and bloch.webp.
//
// Each still is a screenshot of the live scene itself, in the light theme and
// at rest, on a transparent ground. The page shows it inverted in the dark
// theme, which works because the figures are one ink. Re-run this after
// changing a scene in web/src/components/welcome/scenes.tsx.
//
//   cd web && npm run dev            # in one terminal
//   cd web && node ../scripts/scenes/render-posters.mjs [http://localhost:3000]
//
// Set CHROMIUM_PATH to use a Chromium other than the one Playwright installed.
// Needs sharp, which Next.js installs in web/node_modules.
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(process.cwd(), "package.json"));
const { chromium } = require("playwright");
const sharp = require("sharp");

const origin = process.argv[2] ?? "http://localhost:3000";
const FIGURES = ["fridge", "bloch"];
// The frame is 534px wide at a 1280px viewport; this scale makes the still
// 1200px wide, the size the <img> declares.
const SCALE = 1200 / 534;

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  deviceScaleFactor: SCALE,
  // At rest: no turn, and no pause control drawn over the frame.
  reducedMotion: "reduce",
});
await context.addInitScript(() => {
  try {
    localStorage.setItem("theme", "light");
  } catch {}
});
const page = await context.newPage();
await page.goto(origin, { waitUntil: "networkidle" });
// The dev server's own overlay must not be in the picture.
// The page's own canvas colour must not be either: the still is ink on
// transparency, so one file serves both themes.
await page.addStyleTag({
  content: "nextjs-portal{display:none!important} html,body{background:transparent!important}",
});

for (const name of FIGURES) {
  const frame = page.locator(`[data-scene="${name}"]`);
  await frame.scrollIntoViewIfNeeded();
  // The frame hides its still once the scene has drawn a frame.
  await frame.locator("canvas").waitFor({ state: "visible", timeout: 60_000 });
  await page.waitForFunction(
    (n) => document.querySelector(`[data-scene="${n}"]`)?.getAttribute("data-drawn") === "true",
    name,
    { timeout: 60_000 }
  );
  await page.waitForTimeout(800);
  const box = await frame.boundingBox();
  const png = join(here, `../../web/public/welcome/${name}.png`);
  const out = join(here, `../../web/public/welcome/${name}.webp`);
  await page.screenshot({
    path: png,
    omitBackground: true,
    // Inset by the frame's 1px outline and its rounded corners' reach.
    clip: { x: box.x + 2, y: box.y + 2, width: box.width - 4, height: box.height - 4 },
  });
  const { width, height, hasAlpha } = await sharp(png).metadata();
  if (!hasAlpha) throw new Error(`${name}: the still has no transparency`);
  await sharp(png).webp({ quality: 88, alphaQuality: 92, effort: 6 }).toFile(out);
  await rm(png);
  console.log(`wrote ${out} (${width}x${height})`);
}
await browser.close();
