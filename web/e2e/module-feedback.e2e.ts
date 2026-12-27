import { test, expect, type Page } from "@playwright/test";
import { MODULE_FEEDBACK } from "../src/lib/feedback/questions";

/**
 * The feedback form at the foot of a lesson, in a real browser: every module's
 * form fits a phone, and what it sends is what lambda/feedback reads. CI builds
 * with NEXT_PUBLIC_FEEDBACK_URL set to an address that cannot exist; the test
 * answers for it, so nothing leaves the machine. A build without the setting
 * has no form, so there this file skips.
 *
 * Each form's picture is attached to the report.
 */

const ENDPOINT = "https://feedback.invalid/feedback";
const TITLE = { en: "Help improve this module", es: "Ayúdanos a mejorar este módulo" } as const;
const PHONE = { width: 390, height: 844 };

const open = async (page: Page, slug: string, locale: "en" | "es" = "en") => {
  // A lesson has 1 address in both languages; the choice is kept in the browser.
  await page.addInitScript((l) => localStorage.setItem("qc:locale", l), locale);
  await page.goto(`/learn/${slug}.html`);
  await page.locator("h1").first().waitFor();
  const form = page.getByRole("region", { name: TITLE[locale] });
  test.skip(!process.env.CI && (await form.count()) === 0, "built without NEXT_PUBLIC_FEEDBACK_URL");
  await form.scrollIntoViewIfNeeded();
  return form;
};

for (const [slug, questions] of Object.entries(MODULE_FEEDBACK)) {
  for (const locale of ["en", "es"] as const) {
    test(`${slug} (${locale}) fits a phone`, async ({ page }, info) => {
      await page.setViewportSize(PHONE);
      const form = await open(page, slug, locale);
      for (const q of questions) {
        const group = form.getByRole("group", { name: q.text[locale], exact: true });
        await expect(group.getByRole("radio")).toHaveCount(q.options.length);
      }
      const layout = await form.evaluate((el) => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        rows: [...el.querySelectorAll("label:has(input)")].map((l) => l.getBoundingClientRect().height),
        cut: [...el.querySelectorAll("h2, p, legend, label, span, button")].filter((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== "inline").length,
        box: parseFloat(getComputedStyle(el.querySelector("textarea")!).fontSize),
      }));
      expect(layout.overflow).toBeLessThanOrEqual(0);
      expect(layout.cut).toBe(0);
      expect(Math.min(...layout.rows)).toBeGreaterThanOrEqual(44);
      // iOS zooms the page into any field smaller than 16px.
      expect(layout.box).toBeGreaterThanOrEqual(16);
      await info.attach(`${slug}-${locale}-phone`, { body: await form.screenshot(), contentType: "image/png" });
    });
  }
}

test("a learner answers by keyboard, retries a failed send and is thanked", async ({ page }, info) => {
  const sent: unknown[] = [];
  let up = false;
  await page.route(ENDPOINT, async (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status: up ? 200 : 500, headers, json: {} });
  });
  const slug = "03-algorithms";
  const [first] = MODULE_FEEDBACK[slug];
  const form = await open(page, slug);

  await form.getByRole("button", { name: "Send feedback" }).click();
  await expect(form.getByRole("status")).toHaveText("Pick an answer or write a comment first.");
  expect(sent).toHaveLength(0);

  await form.getByRole("radio", { name: first.options[0].text.en, exact: true }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await expect(form.getByRole("radio", { name: first.options[1].text.en, exact: true })).toBeChecked();
  await form.getByRole("textbox").fill("More on the oracle, please.");
  await info.attach("filled-desktop", { body: await form.screenshot(), contentType: "image/png" });

  await form.getByRole("button", { name: "Send feedback" }).click();
  await expect(form.getByRole("status")).toContainText("was not sent");
  await expect(form.getByRole("textbox")).toHaveValue("More on the oracle, please.");

  up = true;
  await form.getByRole("button", { name: "Send feedback" }).click();
  await expect(form.getByText("Thank you. We received your feedback on this module.")).toBeFocused();
  await info.attach("sent-desktop", { body: await form.screenshot(), contentType: "image/png" });
  expect(sent[1]).toEqual({
    section: slug,
    locale: "en",
    answers: { [first.id]: first.options[1].id },
    comment: "More on the oracle, please.",
  });
});

test("the form reads in the dark theme on a phone", async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.setViewportSize(PHONE);
  const form = await open(page, "02-hardware");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await form.getByRole("radio").first().check();
  await info.attach("dark-phone", { body: await form.screenshot(), contentType: "image/png" });
});
