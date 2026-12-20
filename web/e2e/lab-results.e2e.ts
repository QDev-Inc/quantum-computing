import { test, expect, type Page } from "@playwright/test";

/**
 * The lesson page reads what the REAL lab saved.
 *
 * The notebook cards at the foot of a lesson show which exercises passed and
 * whether a saved copy is older than the notebook the lab serves today
 * (src/lib/lab-saves.ts). Both are read from the lab's own IndexedDB storage,
 * a format this repo does not own. The Jest suite pins that format against one
 * captured record; this spec pins it against the lab itself: it passes an
 * exercise in the real lab, saves, and reads the lesson card.
 *
 * It also holds the two promises the reader makes about storage: a lesson
 * visit never creates the lab's database, and the reset the card describes
 * (delete the file in the lab's file browser) brings the course notebook back.
 */

const SECTION = "01-foundations";
const FILE = "01-first-circuit.ipynb";
const NB_PATH = `${SECTION}/notebooks/${FILE}`;
const LAB_DB = "JupyterLite Storage - /lab/";
// tests/solutions/01-foundations/01-first-circuit.py, exercise 1, on one line.
const SOLUTION_1 =
  "ghz5 = ghz_state(n_qubits=5); ghz5_result = device.run(ghz5, shots=2000).result(); ghz5_counts = parse_counts(ghz5_result)";

const card = (page: Page) => page.locator("[data-saved-copy]", { hasText: FILE });
const marks = (page: Page) => card(page).locator("[data-passed]");

async function openLesson(page: Page): Promise<void> {
  // The literal exported file: serve.json turns clean URLs off (see instrument.ts).
  await page.goto(`/learn/${SECTION}.html`);
  await expect(card(page)).toBeVisible();
}

const labDatabases = (page: Page) =>
  page.evaluate(async () => (await indexedDB.databases()).map((db) => db.name));

/** The saved record's version stamp, read (never written) from the lab's storage. */
const savedStamp = (page: Page) =>
  page.evaluate(
    ([name, key]) =>
      new Promise<string | null>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const get = db.transaction("files", "readonly").objectStore("files").get(key);
          get.onsuccess = () => {
            db.close();
            resolve(get.result?.content?.metadata?.ql?.version ?? null);
          };
          get.onerror = () => reject(get.error);
        };
      }),
    [LAB_DB, NB_PATH] as const,
  );

/**
 * Stand in for a copy saved from an earlier course version by changing the
 * stamp inside the saved record. This is the TEST writing to the lab's storage,
 * the way an older lab build once did. The site never does.
 */
const ageSavedCopy = (page: Page) =>
  page.evaluate(
    ([name, key]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("files", "readwrite");
          const store = tx.objectStore("files");
          const get = store.get(key);
          get.onsuccess = () => {
            const record = get.result;
            record.content.metadata.ql = { version: "0000000000000000" };
            store.put(record, key);
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [LAB_DB, NB_PATH] as const,
  );

test("a lesson card shows the exercise passed in the real lab, an older copy, and the reset", async ({
  page,
  context,
}) => {
  // One lab boot plus a Run All (150s budget) and three lesson visits.
  test.setTimeout(480_000);

  // 1. Before the lab has ever run: hollow squares, and no lab database made.
  await openLesson(page);
  await expect(card(page)).toHaveAttribute("data-saved-copy", "none");
  await expect(card(page)).toContainText("Exercises 0 of 2 passed");
  await expect(marks(page)).toHaveCount(2);
  await expect(card(page).locator('[data-passed="true"]')).toHaveCount(0);
  await expect(
    page.getByText("Exercise results show here after the lab saves your notebook", { exact: false }),
  ).toBeVisible();
  expect(await labDatabases(page)).not.toContain(LAB_DB);

  // 2. In the lab: solve exercise 1, run everything, save.
  const lab = await context.newPage();
  await lab.goto("/lab/lab/index.html?path=" + encodeURIComponent(NB_PATH));
  await lab.locator(".jp-Notebook").first().waitFor({ state: "visible", timeout: 120_000 });
  const scaffold = lab.locator(".jp-CodeCell", { hasText: "# Exercise 1:" }).first();
  await scaffold.scrollIntoViewIfNeeded();
  await scaffold.locator(".cm-content").click();
  await lab.keyboard.press("Control+End");
  await lab.keyboard.press("Enter");
  await lab.keyboard.insertText(SOLUTION_1);
  await lab.locator(".lm-MenuBar-itemLabel", { hasText: /^Run$/ }).click();
  await lab.locator(".lm-Menu-itemLabel", { hasText: /^Run All Cells$/ }).click();
  await expect(
    lab.locator(".jp-OutputArea-output", { hasText: "[check] Exercise 1: correct." }).first(),
  ).toBeVisible({ timeout: 150_000 });
  await lab.keyboard.press("Control+s");
  // The save has landed once the lab's storage holds the notebook, stamp intact.
  await expect.poll(() => savedStamp(lab).catch(() => null), { timeout: 30_000 }).toMatch(/^[0-9a-f]{16}$/);

  // 3. The lesson was open the whole time, and nothing tells it the lab saved:
  //    no focus event, no visibility change, no reload. It reads again on its
  //    own while it is in view (LAB_READ_INTERVAL_MS), so exercise 1 fills in.
  await expect(card(page)).toContainText("Exercises 1 of 2 passed", { timeout: 40_000 });
  await expect(card(page)).toHaveAttribute("data-saved-copy", "current");
  await expect(marks(page).nth(0)).toHaveAttribute("data-passed", "true");
  await expect(marks(page).nth(1)).toHaveAttribute("data-passed", "false");
  // A fresh visit reads the same thing.
  await openLesson(page);
  await expect(card(page)).toContainText("Exercises 1 of 2 passed");

  // 4. A copy from an earlier course version: dashed outline, label, reset steps,
  //    and its results are not shown.
  await ageSavedCopy(lab);
  await openLesson(page);
  await expect(card(page)).toHaveAttribute("data-saved-copy", "older");
  await expect(card(page)).toContainText("You have an older saved copy");
  await expect(card(page)).toContainText("right-click the file in the lab's file browser and choose Delete");
  await expect(marks(page)).toHaveCount(0);
  await expect(card(page)).not.toContainText("passed");
  expect(await card(page).evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");

  // 5. The reset the card describes, done in the lab: close, right-click, Delete.
  await lab.bringToFront();
  await lab.locator(".lm-MenuBar-itemLabel", { hasText: /^File$/ }).click();
  await lab.locator(".lm-Menu-itemLabel", { hasText: /^Close Tab$/ }).click();
  const discard = lab.locator(".jp-Dialog .jp-mod-warn, .jp-Dialog button", { hasText: /^Discard$/ });
  if (await discard.first().isVisible().catch(() => false)) await discard.first().click();
  await lab.locator(".jp-DirListing-item", { hasText: "01-first-circuit" }).click({ button: "right" });
  await lab.locator(".lm-Menu-itemLabel", { hasText: /^Delete$/ }).click();
  await lab.locator(".jp-Dialog button", { hasText: /^Delete$/ }).click();
  await expect.poll(() => savedStamp(lab).catch(() => "unreadable"), { timeout: 30_000 }).toBeNull();
  // The course's notebook is still listed: the lab serves it again.
  await expect(lab.locator(".jp-DirListing-item", { hasText: "01-first-circuit" })).toBeVisible();

  await openLesson(page);
  await expect(card(page)).toHaveAttribute("data-saved-copy", "none");
  await expect(card(page)).toContainText("Exercises 0 of 2 passed");
});
