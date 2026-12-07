// Renders scripts/og/share-card.html to web/public/og.jpg: a 1200x630
// screenshot at device scale 1. Needs Playwright with a Chromium it can
// launch (web/ has it as a dev dependency).
//
//   cd web && node ../scripts/og/render.mjs
//
// Set CHROMIUM_PATH to use a Chromium other than the one Playwright installed.
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(process.cwd(), "package.json"));
const { chromium } = require("playwright");

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
});
await page.goto(pathToFileURL(join(here, "share-card.html")).href);
await page.evaluate(() => document.fonts.ready);
const out = join(here, "../../web/public/og.jpg");
await page.screenshot({ path: out, type: "jpeg", quality: 92 });
await browser.close();
console.log(`wrote ${out}`);
