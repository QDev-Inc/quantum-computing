import { test, expect, type Page } from "@playwright/test";

/**
 * Two things about a lesson on a phone that only a real browser shows: what a
 * thumb scroll downloads, and what stays in view while the page scrolls.
 */

const LESSON = "/learn/01-foundations.html";
test.use({ actionTimeout: 15_000 });

test.describe("a thumb on a notebook link", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("scrolling downloads none of the Python runtime", async ({ page }) => {
    const runtime: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/lab/static/pyodide/")) runtime.push(r.url());
    });
    await page.goto(LESSON);
    const run = page.getByRole("link", { name: /Run in browser/i }).nth(1);
    await run.scrollIntoViewIfNeeded();
    const box = (await run.boundingBox())!;
    const from = await page.evaluate(() => window.scrollY);

    // Real touch input, so the browser itself decides this is a scroll. The
    // slow start is a thumb that rests before it moves.
    const cdp = await page.context().newCDPSession(page);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", dy = 0) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y: y - dy }],
      });
    await touch("touchStart");
    await touch("touchMove", 2);
    await page.waitForTimeout(300);
    for (let i = 1; i <= 12; i++) await touch("touchMove", i * 25);
    await touch("touchEnd");

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(from + 100);
    await page.waitForTimeout(500);
    expect(page.url()).toContain(LESSON);
    expect(runtime).toEqual([]);
  });
});

/** Where the pinned sphere sits between the chapter heading and the foot of the screen. */
const pinned = (page: Page) =>
  page.evaluate(() => {
    const group = document.querySelector<HTMLElement>('[role="group"][aria-label="Walkthrough"]')!;
    const heading = group.closest("[data-chapter-index]")!.querySelector("[data-chapter-heading]")!;
    const sphere = group.querySelector("canvas")!.getBoundingClientRect();
    return {
      clear: Math.round(sphere.top - heading.getBoundingClientRect().bottom),
      sphereBottom: Math.round(sphere.bottom),
      height: window.innerHeight,
      beat: group.querySelector('[role="status"]')!.textContent,
    };
  });

for (const viewport of [
  { width: 320, height: 568 },
  { width: 320, height: 800 },
  { width: 390, height: 664 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
]) {
  test(`every beat shows the whole sphere at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(LESSON);
    await page.getByRole("button", { name: "Open all" }).click();
    const group = page.getByRole("group", { name: "Walkthrough" });
    await group.scrollIntoViewIfNeeded();
    await expect(group.locator("canvas")).toBeVisible();
    const beats = await group.getByRole("listitem").count();
    expect(beats).toBeGreaterThan(1);

    for (let i = 0; i < beats; i++) {
      // By scrolling, as a reader does, not with the buttons.
      await page.evaluate(
        ([at, last]) => {
          const el = document.querySelector('[role="group"][aria-label="Walkthrough"]')!;
          const rect = el.getBoundingClientRect();
          const span = rect.height - window.innerHeight;
          window.scrollTo(0, window.scrollY + rect.top + span * (at / last));
        },
        [i, beats - 1] as const,
      );
      await expect(group.getByRole("status")).toHaveText(`Beat ${i + 1} / ${beats}`);
      const at = await pinned(page);
      expect(at.clear, `beat ${i + 1}: ${JSON.stringify(at)}`).toBeGreaterThanOrEqual(0);
      expect(at.sphereBottom, `beat ${i + 1}: ${JSON.stringify(at)}`).toBeLessThanOrEqual(at.height);
    }
  });
}
