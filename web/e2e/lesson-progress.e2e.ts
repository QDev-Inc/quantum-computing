import { test, expect, type Page } from "@playwright/test";

/**
 * A lesson's chapters against a real layout and a real store.
 *
 * Three things here have no meaning in jsdom: that a learner's marks from
 * before a chapter moved still sit on the same chapters of the built page, that
 * a heading folds to one line when it is pinned on a small screen without the
 * text jumping, and that the prose links the renderer adds are where they
 * should be in the exported page.
 */
const chapter = (page: Page, anchor: string) => page.locator(`section[aria-labelledby="${anchor}"]`);
const hydrated = (page: Page) =>
  page.waitForSelector("[data-chapter-body][hidden]", { state: "attached" });

test("marks made before Linear Algebra's quiz moved stay on their chapters", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    // As the older page wrote them: Hands-On was 8, References 10, the quiz 11.
    localStorage.setItem("ql-read:00-linear-algebra", "0,1,2,3,4,5,6,7,8,10");
    localStorage.setItem("ql-total:00-linear-algebra", "12");
    localStorage.setItem("ql-pos:00-linear-algebra", '{"open":[11],"chapter":11,"block":1,"offset":0}');
    localStorage.setItem("qc:section:00-prereqs", "1");
    localStorage.setItem("qc:challenge:prereq-challenge-flip-1", "1");
  });
  await page.goto("/learn/00-linear-algebra.html");
  await hydrated(page);
  const read = (anchor: string) => chapter(page, anchor).locator("[data-read]").getAttribute("data-read");
  expect(await read("hands-on-exercises")).toBe("true");
  expect(await read("references")).toBe("true");
  expect(await read("check-yourself")).toBe("false");
  expect(await read("self-assessment")).toBe("false");
  await expect(page.locator("[data-chapters-read]")).toHaveText("10 of 12 chapters read");
  // The page opens at the first unread chapter, and Resume names the place kept.
  await expect(chapter(page, "check-yourself")).toHaveAttribute("data-open", "true");
  await expect(page.locator("[data-chapter-resume]")).toHaveText("Resume: 09 Check yourself");

  // Finishing the quiz adds its own old number and nothing else changes.
  await chapter(page, "check-yourself").locator("[data-chapter-continue]").click();
  const stored = await page.evaluate(() => ({ ...localStorage }));
  expect(stored["ql-read:00-linear-algebra"]).toBe("0,1,2,3,4,5,6,7,8,10,11");
  expect(stored["qc:section:00-prereqs"]).toBe("1");
  expect(stored["qc:challenge:prereq-challenge-flip-1"]).toBe("1");
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`a pinned heading is one line at ${viewport.width}x${viewport.height}, and the text does not jump`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/learn/00-linear-algebra.html#4-transpose-submatrices-and-the-properties-that-hold");
    await hydrated(page);
    const open = chapter(page, "4-transpose-submatrices-and-the-properties-that-hold");
    const row = open.locator("[data-chapter-row]");
    const nav = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--site-nav-h")),
    );
    await page.waitForTimeout(500);
    // It lands right under the nav, with its whole title showing.
    expect(Math.abs((await row.boundingBox())!.y - nav)).toBeLessThanOrEqual(2);

    // Scroll through the fold in small steps: the text moves by the scroll alone.
    const jumps = await open.evaluate(async (section) => {
      const text = section.querySelector("[data-chapter-body] p")!;
      const out: number[] = [];
      for (let i = 0; i < 12; i++) {
        const [top, y] = [text.getBoundingClientRect().top, window.scrollY];
        window.scrollBy(0, 20);
        await new Promise((r) => setTimeout(r, 60));
        out.push(Math.round(top - text.getBoundingClientRect().top - (window.scrollY - y)));
      }
      return out;
    });
    expect(jumps.every((j) => Math.abs(j) <= 1)).toBe(true);
    const pinned = (await row.boundingBox())!;
    expect(pinned.height).toBeGreaterThanOrEqual(44);
    expect(pinned.height).toBeLessThanOrEqual(48);
    // Folded on screen only: the control's name is still the whole title.
    await expect(row.getByRole("button")).toHaveAccessibleName(/4\. Transpose, submatrices, and the properties that hold/);
  });
}

test("glossary links sit in prose only, a few to a chapter, and lead to the reader's language", async ({ page }) => {
  await page.goto("/learn/03-algorithms.html");
  await hydrated(page);
  const found = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>("a[data-glossary-term]")].map((a) => ({
      href: a.getAttribute("href")!,
      chapter: a.closest("[data-chapter-index]")?.getAttribute("data-chapter-index"),
      misplaced: Boolean(a.closest("pre, code, .katex, h1, h2, h3, h4, summary, .not-prose")),
    })),
  );
  expect(found.length).toBeGreaterThan(5);
  expect(found.filter((f) => f.misplaced || f.chapter == null)).toEqual([]);
  const perChapter = new Map<string, string[]>();
  for (const f of found) perChapter.set(f.chapter!, [...(perChapter.get(f.chapter!) ?? []), f.href]);
  for (const hrefs of perChapter.values()) {
    expect(hrefs.length).toBeLessThanOrEqual(4);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  }
  await page.locator("a[data-glossary-term]").first().click();
  await expect(page).toHaveURL(/\/glossary\/[a-z-]+$/);
  // Back returns the reader to the lesson, at the chapter they left.
  await page.goBack();
  await hydrated(page);
  await expect(page.locator('[data-chapter-index="0"]')).toHaveAttribute("data-open", "true");
});
