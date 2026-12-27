import { test, expect, type Page } from "@playwright/test";

/**
 * A lesson's chapters against a real layout and a real store.
 *
 * These things have no meaning in jsdom: that a learner's marks from before a
 * chapter moved still sit on the same chapters of the built page, that a heading
 * folds to one line when it is pinned on a small screen without the text
 * jumping, that the prose links the renderer adds are where they should be in
 * the exported page, that the Back button returns a reader to the line they
 * left, and that nothing in a lesson is wider than a small phone.
 */
const LESSONS = [
  "00-linear-algebra",
  "00-prereqs",
  "01-foundations",
  "02-hardware",
  "03-algorithms",
  "04-quantum-ml",
  "05-quantum-chemistry",
  "06-hybrid-jobs",
];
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
  // It leads past Hands-On, which is read, to the one other chapter that is not.
  const go = chapter(page, "check-yourself").locator("[data-chapter-continue]");
  await expect(go).toHaveText("Mark read, next: Self-Assessment");
  await go.click();
  await expect(chapter(page, "self-assessment")).toHaveAttribute("data-open", "true");
  await expect(page.locator('[data-chapter-index][data-open="true"]')).toHaveCount(1);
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
});

test("Back from a glossary page returns the reader to the link they followed", async ({ page }) => {
  await page.goto("/learn/03-algorithms.html");
  await hydrated(page);
  // The last link of a chapter well down the page: nothing opens or scrolls
  // there on a fresh visit, so only a kept place can bring the reader back.
  const index = await page.evaluate(() =>
    Math.max(
      ...[...document.querySelectorAll("a[data-glossary-term]")].map((a) =>
        Number(a.closest("[data-chapter-index]")!.getAttribute("data-chapter-index")),
      ),
    ),
  );
  expect(index).toBeGreaterThan(1);
  const section = page.locator(`[data-chapter-index="${index}"]`);
  await section.locator("[data-chapter-heading] button").click();
  await expect(section).toHaveAttribute("data-open", "true");
  const link = section.locator("a[data-glossary-term]").last();
  await link.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(600); // the place is written a moment after the scroll
  const before = (await link.boundingBox())!.y;
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  await link.click();
  await expect(page).toHaveURL(/\/glossary\/[a-z-]+$/);
  await page.goBack();
  await hydrated(page);
  await expect(section).toHaveAttribute("data-open", "true");
  await expect.poll(async () => Math.abs((await link.boundingBox())!.y - before)).toBeLessThanOrEqual(2);
});

test("no lesson scrolls sideways on the narrowest phone, in either language", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 800 });
  const wide: string[] = [];
  for (const locale of ["en", "es"]) {
    await page.goto("/learn/01-foundations.html");
    await page.evaluate((l) => localStorage.setItem("qc:locale", l), locale);
    for (const slug of LESSONS) {
      await page.goto(`/learn/${slug}.html`);
      await hydrated(page);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await page.locator('[data-chapter-index="0"] .text-action').first().click();
      await expect(page.locator('[data-chapter-index][data-open="false"]')).toHaveCount(0);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) wide.push(`${locale} ${slug}: ${over}px`);
    }
  }
  expect(wide).toEqual([]);
});

test("a link to a chapter opens it in the reader's language, whichever language it was copied in", async ({ browser }) => {
  for (const [saved, anchor, shown] of [
    ["es", "referencias", "referencias"],
    ["es", "references", "referencias"],
    ["en", "referencias", "references"],
    ["en", "references", "references"],
  ]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.addInitScript((l) => localStorage.setItem("qc:locale", l), saved);
    await page.goto(`/learn/00-prereqs.html#${anchor}`);
    await expect(chapter(page, shown), `${saved} reader, #${anchor}`).toHaveAttribute("data-open", "true");
    await expect(page.locator('[data-chapter-index][data-open="true"]')).toHaveCount(1);
    // Held there while the page changes language and lays itself out.
    await page.waitForTimeout(1000);
    const box = await chapter(page, shown).boundingBox();
    expect(Math.abs(box!.y - 57), `${saved} reader, #${anchor}`).toBeLessThan(4);
    await context.close();
  }
});

test("a scroll with no input event is not undone when the page changes height", async ({ page }) => {
  await page.goto("/learn/00-linear-algebra.html#4-transpose-submatrices-and-the-properties-that-hold");
  const heading = chapter(page, "4-transpose-submatrices-and-the-properties-that-hold");
  await expect(heading).toHaveAttribute("data-open", "true");
  // Inside the time the place is held: what a scrollbar, find-in-page or an agent does.
  const [before, after] = await page.evaluate(async () => {
    const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await frames();
    window.scrollBy(0, 300);
    await frames();
    const y = window.scrollY;
    document.body.appendChild(Object.assign(document.createElement("div"), { style: "height: 200px" }));
    await frames();
    return [y, window.scrollY];
  });
  expect(Math.abs(after - before)).toBeLessThanOrEqual(1);
});

test("Resume returns to a finished quiz at its result", async ({ page, context }) => {
  await page.goto("/learn/00-prereqs.html#placement-quiz");
  const quiz = page.locator("[data-quiz]");
  const pass = quiz.getByRole("button", { name: /^I don.t know/ });
  await expect(pass).toHaveCount(10);
  for (let left = 10; left > 0; left--) {
    await pass.first().click();
    await expect(pass).toHaveCount(left - 1);
  }
  await page.mouse.wheel(0, 40);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ql-pos:00-prereqs"))).toContain('"part"');
  // The next day: the answers are withheld, their cards being due.
  const next = await context.newPage();
  await next.clock.setFixedTime(new Date(Date.now() + 36 * 3600 * 1000));
  await next.goto("/learn/00-prereqs.html");
  await next.locator("[data-chapter-resume]").click();
  await expect(next.locator("[data-quiz-last]")).toBeInViewport();
});
