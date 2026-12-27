import { test, expect, type Page } from "@playwright/test";

/**
 * What an agent gets from the exported site, read the two ways agents read
 * it: as a fetched document with no JavaScript, and in a browser through the
 * accessibility tree. docs/agent-access.md has the rules this holds.
 */

/** The page's text as a fetch-only reader sees it: scripts and styles removed. */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");
}

test("a lesson's checks and code are text in the static page", async ({ request }) => {
  const foundations = visibleText(await (await request.get("/learn/01-foundations.html")).text());
  expect(foundations).toContain("Prepare the Bell state");
  expect(foundations).toContain("Load activity");
  const algebra = visibleText(await (await request.get("/learn/00-linear-algebra.html")).text());
  expect(algebra).toContain("import numpy as np");
});

test("the agent files are served and agree with each other", async ({ request }) => {
  const llms = await request.get("/llms.txt");
  expect(llms.ok()).toBe(true);
  const index = await llms.text();
  expect(index).toMatch(/^# Quantum Learner/);

  const curriculum = await (await request.get("/curriculum.json")).json();
  expect(curriculum.sections).toHaveLength(8);
  const check = curriculum.sections
    .flatMap((s: { checks: Array<{ id: string }> }) => s.checks)
    .find((c: { id: string }) => c.id === "challenge:c6omjbc");
  expect(check).toBeDefined();
  // Questions carry no answers; the answers are a separate fetch.
  expect(check).not.toHaveProperty("reference");
  const answers = await (await request.get("/curriculum-answers.json")).json();
  expect(answers.answers["challenge:c6omjbc"]).toBeDefined();

  const md = await request.get("/learn/01-foundations/index.md");
  expect(md.ok()).toBe(true);
  const lesson = await md.text();
  expect(lesson).toContain('<a id="check-challenge-c6omjbc"></a>');
  expect(lesson).toContain("Prepare the Bell state");

  const site = await (await request.get("/site.json")).json();
  expect(site.documents.length).toBeGreaterThan(100);
});

// The .html paths are deliberate: the local static server lists a directory
// that sits beside a page of the same name (out/agents/ holds index.md), where
// Amplify serves the page.
test("a link to a check opens it ready to answer", async ({ page }) => {
  await page.goto("/learn/01-foundations.html#check-challenge-c6omjbc");
  await expect(page.getByRole("textbox", { name: "Your circuit" }).first()).toBeVisible({ timeout: 2_000 });
  await expect(page.locator("#check-challenge-c6omjbc")).toBeInViewport();
});

test("the page for agents names the files and what is not available", async ({ page }) => {
  await page.goto("/agents.html");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /llms\.txt/ }).first()).toBeVisible();
  await expect(page.getByText(/not available on this site/i).first()).toBeVisible();
});

test("a challenge's after-a-miss hints stay out of the page until a wrong answer", async ({ request }) => {
  const curriculum = await (await request.get("/curriculum.json")).json();
  const check = curriculum.sections
    .flatMap((s: { checks: Array<{ id: string }> }) => s.checks)
    .find((c: { id: string }) => c.id === "challenge:c6omjbc");
  expect(check.hints).toEqual([]);
  expect(check.hintsAfterMiss.length).toBeGreaterThan(0);
  const page = visibleText(await (await request.get("/learn/01-foundations.html")).text());
  for (const hint of check.hintsAfterMiss as string[]) expect(page).not.toContain(hint.slice(0, 60));
});

test("every file robots.txt names resolves", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  const paths = [...robots.matchAll(/^#\s+(https:\/\/\S+)/gm)].map((m) => new URL(m[1]).pathname);
  expect(paths).toContain("/schemas/curriculum.v1.schema.json");
  expect(paths.filter((p) => p.endsWith("/"))).toEqual([]);
  for (const p of paths) expect([p, (await request.get(p)).status()]).toEqual([p, 200]);
});

type Answers = Record<string, { reference: { options?: string[]; numbers?: Array<{ value: number }> } }>;

/** Answer a marked question from curriculum-answers.json, the way an agent would. */
async function answerRight(page: Page, id: string, answers: Answers) {
  const question = page.locator(`[data-question="${id}"]`);
  await expect(question).toBeVisible({ timeout: 5_000 });
  const { options, numbers } = answers[id].reference;
  // Option text shows its backticked parts as code, so it is matched without them.
  for (const text of options ?? []) {
    await question
      .locator("fieldset button")
      .filter({ hasText: text.replaceAll("`", "") })
      .first()
      .click();
  }
  for (const [i, n] of (numbers ?? []).entries()) await question.getByRole("textbox").nth(i).fill(String(n.value));
  await question.getByRole("button", { name: "Check answer" }).click();
  await expect(question.locator('[data-verdict="right"]')).toBeVisible();
}

test("a recall card is a named group an agent can answer by role and name", async ({ page, request }) => {
  const { answers } = await (await request.get("/curriculum-answers.json")).json();
  await page.goto("/learn/00-linear-algebra.html#check-linalg-linear-equation-shape");
  await expect(page.getByRole("group", { name: /^Recall Which of these equations are linear/ })).toBeVisible({
    timeout: 5_000,
  });
  await answerRight(page, "linalg-linear-equation-shape", answers);
  await expect(page.locator('[data-question="linalg-linear-equation-shape"]').getByRole("status")).toContainText(/review/i);
});

test("the placement quiz marks ten answers and says where to start, at 320px wide", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const curriculum = await (await request.get("/curriculum.json")).json();
  const { answers } = await (await request.get("/curriculum-answers.json")).json();
  const quiz = curriculum.sections
    .find((s: { slug: string }) => s.slug === "00-prereqs")
    .checks.filter((c: { kind: string }) => c.kind === "quiz");
  expect(quiz).toHaveLength(10);
  await page.goto(`/learn/00-prereqs.html#${quiz[0].anchor}`);
  for (const { id } of quiz) await answerRight(page, id, answers);
  const result = page.locator('[data-quiz-result="pass"]');
  await expect(result).toContainText("10 of 10 right");
  await expect(result.locator("[data-placement-next]")).toHaveAttribute("href", /^\/learn\/01-foundations/);
  // Nothing in the quiz is wider than the screen.
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
});

test("the site's own file of marked questions covers every quiz question and recall card", async ({ request }) => {
  for (const base of ["", "/es"]) {
    const curriculum = await (await request.get(`${base}/curriculum.json`)).json();
    const { questions } = await (await request.get(`${base}/review-questions.json`)).json();
    const ids = curriculum.sections
      .flatMap((s: { checks: Array<{ id: string; kind: string }> }) => s.checks)
      .filter((c: { kind: string }) => c.kind === "quiz" || c.kind === "card")
      .map((c: { id: string }) => c.id);
    expect(Object.keys(questions).sort()).toEqual([...ids].sort());
  }
});
