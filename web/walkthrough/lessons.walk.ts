import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { assertSameOrigin, instrument } from "../e2e/_support/instrument";

/**
 * Open every lesson the way a reader does, in both languages: load the page,
 * open each chapter, scroll through it so every interactive block mounts, and
 * require that nothing on the page failed.
 *
 * What it catches that no unit test can: a fenced block whose JSON no longer
 * parses in the real renderer (it renders an error card, marked
 * `data-widget-error`), a formula KaTeX rejects (`.katex-error`), a widget
 * chunk that 404s, an uncaught exception while a chapter mounts, and a chapter
 * that opens to nothing.
 */

interface Manifest {
  sections: { dirName: string }[];
}
const manifest = JSON.parse(
  readFileSync(path.join(__dirname, "../src/lib/content-manifest.json"), "utf8"),
) as Manifest;
const SECTIONS = manifest.sections.map((s) => s.dirName);

test("the manifest lists the sections to walk", () => {
  // A walkthrough over an empty list would pass while checking nothing.
  expect(SECTIONS.length).toBeGreaterThanOrEqual(8);
});

for (const locale of ["en", "es"] as const) {
  for (const section of SECTIONS) {
    test(`lesson ${section} (${locale}): every chapter opens and nothing fails`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(240_000);
      // Lessons keep one address per language; the saved preference decides.
      await page.addInitScript((l) => {
        try {
          window.localStorage.setItem("qc:locale", l);
        } catch {
          /* storage unavailable: the page falls back to English */
        }
      }, locale);

      const { external, failed } = instrument(page, baseURL, `lesson ${section}`);
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));

      // cleanUrls is off, so the exported file name is the address.
      await page.goto(`/learn/${section}.html`);
      const chapters = page.locator("[data-chapter-index]");
      await expect(chapters.first()).toBeVisible({ timeout: 30_000 });
      const total = await chapters.count();
      expect(total, "a lesson has several chapters").toBeGreaterThan(2);

      for (let i = 0; i < total; i++) {
        const chapter = chapters.nth(i);
        const toggle = chapter.locator("button[aria-expanded]").first();
        if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
        const body = chapter.locator("[data-chapter-body]");
        await expect(body, `chapter ${i + 1} opens`).toBeVisible();
        expect(
          ((await body.innerText()) ?? "").trim().length,
          `chapter ${i + 1} of ${section} has content`,
        ).toBeGreaterThan(0);
        // Interactive blocks are code-split and mount as they come into view:
        // walk down the chapter so each one loads.
        const height = await body.evaluate((el) => el.scrollHeight);
        for (let y = 0; y < height; y += 600) {
          await body.evaluate((el, top) => {
            window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + top);
          }, y);
          await page.waitForTimeout(60);
        }
      }
      await page.waitForLoadState("networkidle");

      await expect(
        page.locator("[data-widget-error]"),
        "no interactive block rendered its error card",
      ).toHaveCount(0);
      await expect(page.locator(".katex-error"), "no formula failed to render").toHaveCount(0);
      expect(pageErrors, "no uncaught exception").toEqual([]);
      expect(failed, "no request failed").toEqual([]);
      assertSameOrigin(external, `lesson ${section}`);
    });
  }
}
