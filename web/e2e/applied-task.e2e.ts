import { expect, test, type Page } from "@playwright/test";

/**
 * An applied task in the built site: marked questions under the brief, and one
 * full reply that opens only when they are all answered and is there again on
 * the next visit. The link is the first question's own, which mounts the quiz.
 */
const quiz = (page: Page) =>
  page.locator("[data-quiz]").filter({ has: page.getByRole("heading", { level: 3, name: /^(Applied task|Encargo práctico)$/ }) });

for (const [locale, name, unsure] of [
  ["en", "Applied task", "I don't know"],
  ["es", "Encargo práctico", "No lo sé"],
] as const) {
  test(`marks every question, then offers the full reply (${locale})`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem("qc:locale", l), locale);
    await page.goto("/learn/02-hardware.html#check-quiz-apply-hw-signal");
    const task = quiz(page);
    await expect(task.getByRole("heading", { level: 3, name })).toBeVisible();
    const questions = task.locator("ol > li");
    const n = await questions.count();
    expect(n).toBeGreaterThanOrEqual(5);
    await expect(task.locator("[data-worked-reply]")).toHaveCount(0);
    for (let i = 0; i < n; i++) {
      await questions.nth(i).getByRole("button", { name: unsure }).click();
      await expect(task.locator("[data-worked-reply]")).toHaveCount(i === n - 1 ? 1 : 0);
    }
    const reply = task.locator("[data-worked-reply]");
    await reply.locator("summary").click();
    await expect(reply.getByText("$159.30")).toBeVisible();
    // Nothing in it is wider than the page.
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

    await page.reload();
    await expect(quiz(page).locator("[data-worked-reply]")).toHaveCount(1);
  });
}
