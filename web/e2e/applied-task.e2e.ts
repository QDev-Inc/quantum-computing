import { test, expect } from "@playwright/test";

/**
 * An applied task worked with the keyboard alone, on the exported site: the
 * worked example stays closed until the learner writes something, says so, and
 * opens for a learner who only writes where they got stuck; the text is still
 * there after a reload. Then the layout a component test cannot see: where the
 * page is after the example opens, and whether the chapter fits a small phone.
 */
test("an applied task can be worked by keyboard, and keeps the answer over a reload", async ({ page }) => {
  await page.goto("/learn/02-hardware.html#check-quiz-apply-hw-1");
  const card = page.getByRole("group", { name: "Applied task" });
  const answer = card.getByRole("textbox", { name: "Your answer" });
  await expect(answer).toBeVisible({ timeout: 5_000 });
  await expect(card.getByRole("list", { name: "What a good answer does" })).toBeVisible();

  const show = card.getByRole("button", { name: "Show the worked example" });
  await expect(show).toHaveAttribute("aria-disabled", "true");
  await expect(card.getByText(/Stuck\? Write what you tried/)).toBeVisible();

  // Pressing it early goes to the answer box, with nothing revealed.
  await show.focus();
  await page.keyboard.press("Enter");
  await expect(answer).toBeFocused();
  const example = card.getByRole("group", { name: "One worked example" });
  await expect(example).toHaveCount(0);

  const stuck = "I have the gate counts and F, and I do not see what F does to the shots.";
  await page.keyboard.type(stuck);
  await expect(card.getByText(/ready to open/)).toBeVisible();
  await page.keyboard.press("Tab"); // Hint
  await page.keyboard.press("Tab");
  await expect(show).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(example).toBeFocused();
  await expect(card.getByText(stuck)).toBeVisible();
  await expect(example.getByRole("cell", { name: "$2,865.12" })).toBeVisible();

  const line = card.getByRole("checkbox").first();
  await line.focus();
  await page.keyboard.press("Space");
  await expect(line).toBeChecked();
  await card.getByRole("button", { name: "Hard" }).focus();
  await page.keyboard.press("Enter");
  await expect(card.getByText(/Next review/)).toBeVisible();

  await page.reload();
  await expect(answer).toHaveValue(stuck, { timeout: 5_000 });
  await expect(example).toHaveCount(0);
});

const LESSONS = [
  { path: "/learn/06-hybrid-jobs.html", id: "apply-jobs-1", minutes: "105 min" },
  { path: "/learn/02-hardware.html", id: "apply-hw-1", minutes: "50 min" },
];
const ANSWERS = {
  short: "I counted nine tasks a step and stopped there.",
  long: "One line of a full reply, about as long as a line tends to be.\n".repeat(45),
};

for (const { path, id, minutes } of LESSONS) {
  for (const [size, text] of Object.entries(ANSWERS)) {
    for (const width of [390, 1280]) {
      test(`${id}: after a ${size} answer at ${width}px the example opens in view`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${path}#check-quiz-${id}`);
        const card = page.getByRole("group", { name: "Applied task" });
        await card.getByRole("textbox", { name: "Your answer" }).fill(text, { timeout: 5_000 });
        await card.getByRole("button", { name: "Show the worked example" }).click();

        const example = card.getByRole("group", { name: "One worked example" });
        await expect(example).toBeFocused();
        // Its first line is on screen, below everything pinned to the top.
        const pinned = page.locator('[data-open="true"] > [data-chapter-heading]').filter({ hasText: "Put it to work" });
        if (width > 640) await expect(pinned).toContainText(minutes);
        // The row is what shows: once folded, the heading's own box runs on below it, unseen.
        const row = pinned.locator("[data-chapter-row]");
        const place = async () => {
          const [head, body] = [(await row.boundingBox())!, (await example.boundingBox())!];
          return { clear: body.y >= head.y + head.height, high: body.y < 400 };
        };
        await expect.poll(place).toEqual({ clear: true, high: true });

        await card.getByRole("button", { name: "Hide the worked example" }).click();
        const show = card.getByRole("button", { name: "Show the worked example" });
        await expect(show).toBeFocused();
        await expect(show).toBeInViewport({ ratio: 1 });
      });
    }
  }
}

for (const locale of ["en", "es"]) {
  test(`the task chapters fit a 320px screen (${locale})`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.addInitScript((l) => localStorage.setItem("qc:locale", l), locale);
    for (const [path, id] of [
      ["/learn/01-foundations.html", "apply-found-1"],
      ["/learn/02-hardware.html", "apply-hw-1"],
      ["/learn/06-hybrid-jobs.html", "apply-jobs-1"],
    ]) {
      await page.goto(`${path}#check-quiz-${id}`);
      const card = page.getByRole("group", { name: locale === "es" ? "Encargo práctico" : "Applied task" });
      await card.getByRole("textbox").fill(ANSWERS.short, { timeout: 5_000 });
      await card.getByRole("button", { name: locale === "es" ? "Mostrar el ejemplo resuelto" : "Show the worked example" }).click();
      await expect(card.getByRole("table").first()).toBeAttached();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}
