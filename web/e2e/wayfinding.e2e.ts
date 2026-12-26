import { test, expect, type Page } from "@playwright/test";

/**
 * Finding the way: what stays pinned on a phone, the lesson menu in the bar,
 * and the next step a returning reader is given. The .html paths are for the
 * local static server, as in agent-access.e2e.ts.
 */

const PHONE = { width: 390, height: 844 };
const LESSON = "/learn/01-foundations.html";

const navVariable = (page: Page) =>
  page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--site-nav-h")));

test.describe("on a phone", () => {
  test.use({ viewport: PHONE });

  test("only the bar stays pinned, and --site-nav-h is its height", async ({ page }) => {
    await page.goto(LESSON);
    const links = page.locator("#site-links");
    await expect(links.getByRole("link", { name: "Lessons" })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 1500));
    await expect(links).not.toBeInViewport();
    const bar = (await page.getByRole("banner").boundingBox())!;
    expect(bar.y).toBe(0);
    expect(bar.height).toBe(await navVariable(page));
    // A chapter's pinned heading meets the bar with no gap and no overlap.
    const heading = await page
      .locator('[data-chapter-index="0"] [data-chapter-heading]')
      .evaluate((el) => el.getBoundingClientRect().top);
    expect(heading).toBeCloseTo(bar.height, 0);
  });

  test("the lesson menu opens from the bar and covers none of the text", async ({ page }) => {
    await page.goto(LESSON);
    const menu = page.getByRole("banner").getByRole("button", { name: "Lesson menu" });
    await page.evaluate(() => window.scrollTo(0, 1500));
    const button = (await menu.boundingBox())!;
    const bar = (await page.getByRole("banner").boundingBox())!;
    expect(button.y).toBeGreaterThanOrEqual(0);
    expect(button.y + button.height).toBeLessThanOrEqual(bar.height);

    await menu.click();
    const drawer = page.getByRole("dialog", { name: "Learning path navigation" });
    await expect(drawer.getByRole("link", { name: /Quantum Algorithms/ })).toBeVisible();
    await expect(drawer).toBeFocused();
    // The close button takes the menu button's place.
    const close = page.getByRole("button", { name: "Close lesson menu" });
    const x = (await close.boundingBox())!;
    expect([x.x, x.y]).toEqual([button.x, button.y]);
    await close.click();
    await expect(drawer).toHaveCount(0);
    await expect(menu).toBeFocused();
    // By keyboard as by touch: focus moves into the dialog, and back out.
    await page.keyboard.press("Enter");
    await expect(drawer).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
  });

  test("a screen turned wide with the lesson menu open gets its page back", async ({ page }) => {
    await page.goto(LESSON);
    await page.getByRole("button", { name: "Lesson menu", exact: true }).click();
    await expect(page.locator("#lesson-content")).toHaveAttribute("inert", "");
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator("[inert]")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  });
});

/** Foundations finished and four chapters of Algorithms read. */
const partway = (page: Page) =>
  page.evaluate(() => {
    localStorage.setItem("qc:section:01-foundations", "1");
    localStorage.setItem("ql-total:03-algorithms", "12");
    localStorage.setItem("ql-read:03-algorithms", "0,1,2,3");
    localStorage.setItem("ql-last", "03-algorithms");
  });

test.describe("looking something up keeps the reader's place", () => {
  for (const [term, link] of [
    ["qubit", /Foundations/],
    ["amplitude", /Prerequisites/],
    ["hilbert-space", /Prerequisites/],
  ] as const) {
    test(`from the ${term} page`, async ({ page }) => {
      await page.goto(`/glossary/${term}.html`);
      await partway(page);
      await page.getByRole("region", { name: "Keep going" }).getByRole("link", { name: link }).click();
      await page.waitForURL(/\/learn\/.+#/);
      await expect(page.locator("[data-chapter-index='0']")).toBeAttached();
      await page.goto("/index.html");
      await expect(page.getByRole("link", { name: "Continue: Quantum Algorithms" })).toBeVisible();
      await expect(page.getByText("Chapter 5 of 12")).toBeVisible();
    });
  }

  test("a first visit that only takes the placement quiz still finds where to start", async ({ page }) => {
    await page.goto("/index.html");
    await page.getByRole("link", { name: /placement quiz/i }).click();
    await page.waitForURL(/#placement-quiz$/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("ql-total:00-prereqs"))).not.toBeNull();
    expect(await page.evaluate(() => localStorage.getItem("ql-last"))).toBeNull();
    await page.goto("/review.html");
    await expect(page.getByRole("link", { name: "Find where to start" })).toBeVisible();
  });
});

test("opening a lesson is enough for the next visit to lead back to it", async ({ page }) => {
  await page.goto(LESSON);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ql-last"))).toBe("01-foundations");
  await page.goto("/review.html");
  await expect(page.getByRole("link", { name: "Continue: Quantum Computing Foundations" })).toBeVisible();
  await expect(page.getByText(/^Chapter 1 of \d+$/)).toBeVisible();
});

test("the calendar reminder downloads as an event, with no server", async ({ page }) => {
  await page.goto("/review.html");
  await page.evaluate(() => {
    const today = Math.floor(Date.now() / 86_400_000);
    localStorage.setItem(
      "qc:card:a",
      JSON.stringify({ reps: 2, lapses: 0, stability: 6, difficulty: 5, dueEpochDay: today + 3, lastEpochDay: today - 3 }),
    );
  });
  await page.reload();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Add a reminder to my calendar" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^review-\d{4}-\d\d-\d\d\.ics$/);
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).toString("utf8")).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]*DTSTART:\d{8}T180000\r\n/);
});

test("a term page leads to the open chapter that teaches it", async ({ page, request }) => {
  await page.goto("/glossary/entanglement.html");
  const href = await page.getByRole("link", { name: "Learn it in Foundations: Entanglement" }).getAttribute("href");
  const [path, hash] = href!.split("#");
  expect((await request.get(`${path}.html`)).ok()).toBe(true);
  await page.goto(`${path}.html#${hash}`);
  await expect(page.locator(`section[aria-labelledby="${hash}"]`)).toHaveAttribute("data-open", "true");
});
