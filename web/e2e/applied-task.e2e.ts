import { test, expect } from "@playwright/test";

/**
 * An applied task worked with the keyboard alone, on the exported site: the
 * worked example stays closed until the learner writes something, says so, and
 * opens for a learner who only writes where they got stuck; the text is still
 * there after a reload.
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
  await expect(card.getByRole("status").first()).toContainText("ready to open");
  await page.keyboard.press("Tab"); // Hint
  await page.keyboard.press("Tab");
  await expect(show).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(example).toBeVisible();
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
