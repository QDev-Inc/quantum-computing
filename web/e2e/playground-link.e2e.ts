import { test, expect, type Page } from "@playwright/test";

/**
 * "Open in Playground", followed from deep inside a lesson.
 *
 * The circuit travels in the address after `#`, and the router looks for an
 * element with that id to scroll to. There is none, so without help the
 * Playground opens at the lesson's scroll position, with its editor off screen
 * above. Only a real browser scrolls, so this is held here and not in Jest.
 */

// The literal exported file: serve.json turns clean URLs off.
const LESSON = "/learn/01-foundations.html";
test.use({ actionTimeout: 15_000 });
const editor = (page: Page) => page.getByRole("textbox", { name: "qsim circuit source" });
const bellLink = (page: Page) =>
  page.getByRole("link", { name: "Open in Playground: H q0, CNOT 0→1", exact: true });

/** Open every chapter and go down to the step-through card of the Bell circuit. */
async function openLessonAtBell(page: Page): Promise<void> {
  await page.goto(LESSON);
  await page.getByRole("button", { name: "Open all" }).click();
  // A card is its own text until the reader comes near it.
  await page.locator('[data-widget-placeholder="qscrub"]').last().scrollIntoViewIfNeeded();
  await bellLink(page).scrollIntoViewIfNeeded();
  expect(await scrollY(page)).toBeGreaterThan(1000);
}

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`a lesson's circuit opens with the editor in view at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openLessonAtBell(page);
    await bellLink(page).click();
    await page.waitForURL(/\/playground/);
    await expect(editor(page)).toHaveValue("qubits 2\nH 0\nCNOT 0 1");
    await expect(editor(page)).toBeInViewport({ ratio: 1 });
    expect(await scrollY(page)).toBe(0);
  });
}

test("the keyboard lands in the same place, and Back returns to the card", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLessonAtBell(page);
  await bellLink(page).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/playground/);
  await expect(editor(page)).toBeInViewport({ ratio: 1 });

  await page.goBack();
  await expect(bellLink(page)).toBeInViewport();
});

test("coming back to the Playground keeps the reader's place in it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLessonAtBell(page);
  await bellLink(page).click();
  await page.waitForURL(/\/playground/);
  await expect(editor(page)).toBeInViewport({ ratio: 1 });
  // The footer's link, so the reader leaves from the bottom of the page.
  const glossary = page.getByRole("contentinfo").getByRole("link", { name: "Glossary" });
  await glossary.scrollIntoViewIfNeeded();
  const left = await scrollY(page);
  expect(left).toBeGreaterThan(500);
  await glossary.click();
  await page.waitForURL(/\/glossary/);
  await page.goBack();
  await page.waitForURL(/\/playground/);
  await expect(editor(page)).toHaveValue(/CNOT 0 1/);
  await expect.poll(async () => Math.abs((await scrollY(page)) - left)).toBeLessThan(150);
});

test("a circuit that leaves a qubit idle keeps the card's qubit count", async ({ page }) => {
  await page.goto(`${LESSON}#check-challenge-c6omjbc`);
  // The Ψ+ card further down asks for "the Bell state" too.
  const card = page.getByRole("group", { name: /Prepare the Bell state \|Φ\+/ });
  await card.getByRole("textbox").fill("H 0");
  await card.getByRole("button", { name: "Check" }).click();
  await card.getByRole("link", { name: /^Open in Playground/ }).click();
  await page.waitForURL(/\/playground/);
  await expect(editor(page)).toHaveValue("qubits 2\nH 0");
  await expect(page.getByText("|10⟩").first()).toBeVisible();
});
