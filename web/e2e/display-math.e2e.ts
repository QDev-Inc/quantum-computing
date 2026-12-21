import fs from "fs";
import path from "path";
import { test, expect } from "@playwright/test";

/**
 * No display equation in any lesson is wider than a 360px phone.
 *
 * KaTeX never wraps a line. An equation wider than the column scrolls inside
 * its own box, and on a phone nothing shows that it does: the CNOT truth table
 * in Foundations was one 654px line in a 350px box, cut off after the second
 * of its four cases, so both cases where the target flips were off screen.
 * The fix for an equation this finds is in the GUIDE: break it into rows with
 * `\begin{aligned}`, in GUIDE.md and GUIDE.es.md alike.
 *
 * This has to run in a browser. Whether an equation fits is decided by KaTeX's
 * fonts and the column's real width, which jsdom does not compute, and the
 * build's own KaTeX check (ci.yml greps the export for `katex-error`) says
 * nothing about width.
 *
 * Every chapter is measured, not only the open one. A closed chapter is
 * `hidden="until-found"` once hydrated (`data-closed` before), which skips
 * its layout, so the test waits for hydration and opens them all
 * first. Both languages are measured: a Spanish guide carries its own copy of
 * each equation, and `\text{…}` inside one is longer in Spanish.
 */
const WIDTH = 360;

const manifest = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../src/lib/content-manifest.json"), "utf8"),
) as { sections: { slug: string }[] };
const slugs = manifest.sections.map((s) => s.slug);

test.use({ viewport: { width: WIDTH, height: 780 } });

test("the manifest lists the lessons to measure", () => {
  expect(slugs.length).toBeGreaterThanOrEqual(8);
});

for (const locale of ["en", "es"] as const) {
  for (const slug of slugs) {
    test(`display math fits at ${WIDTH}px: ${slug} (${locale})`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("qc:locale", value), locale);
      // The export writes one file per route, and the test server maps no clean URLs.
      await page.goto(`/learn/${slug}.html`);
      await expect(page.locator("article.prose")).toBeVisible();
      // The language is read from storage after hydration; wait for it.
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      // Before hydration a closed chapter is marked data-closed (hidden by
      // CSS) rather than hidden; the chapter's effect swaps the mark for
      // hidden="until-found". Wait for the swap, or a chapter un-hidden below
      // could still be data-closed and measure as zero wide.
      await expect(page.locator("article.prose [data-closed]")).toHaveCount(0);

      const measured = await page.evaluate(async () => {
        for (const el of document.querySelectorAll("article.prose [hidden]")) el.removeAttribute("hidden");
        await document.fonts.ready;
        // Two frames: one for the newly shown chapters to lay out, one for
        // any font that swapped in to settle.
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return [...document.querySelectorAll<HTMLElement>("article.prose .katex-display")].map((el) => ({
          over: el.scrollWidth - el.clientWidth,
          width: el.scrollWidth,
          box: el.clientWidth,
          tex: el.querySelector("annotation")?.textContent?.trim().slice(0, 90) ?? "",
        }));
      });

      // Laid out for real: a skipped layout reports a zero-width box, which
      // would pass the overflow check without measuring anything.
      for (const m of measured) expect(m.box, `not laid out: ${m.tex}`).toBeGreaterThan(200);

      const tooWide = measured
        .filter((m) => m.over > 1)
        .map((m) => `${m.width}px in a ${m.box}px column: ${m.tex}`);
      expect(tooWide, "break these into \\begin{aligned} rows in GUIDE.md and GUIDE.es.md").toEqual([]);
    });
  }
}

test("the measurement sees the lessons' equations", async ({ page }) => {
  // Guards the selector. If the renderer stops emitting .katex-display, every
  // test above passes on an empty list.
  await page.goto("/learn/01-foundations.html");
  await expect(page.locator("article.prose")).toBeVisible();
  const count = await page.evaluate(() => {
    for (const el of document.querySelectorAll("article.prose [hidden]")) el.removeAttribute("hidden");
    return document.querySelectorAll("article.prose .katex-display").length;
  });
  expect(count).toBeGreaterThanOrEqual(3);
});
