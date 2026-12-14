import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { assertSameOrigin, instrument } from "../e2e/_support/instrument";

/**
 * Run EVERY browser-runnable notebook in the real lab, top to bottom, exactly
 * as shipped (exercises unsolved), and require:
 *
 *   - every code cell executed,
 *   - no cell raised,
 *   - no exercise check reports "correct" (an unsolved notebook that passes
 *     its own check is grading something the teaching cells already defined),
 *   - no request left the site and none failed.
 *
 * The Python suite proves the same notebooks under CPython; this proves them
 * under the Pyodide kernel a learner actually gets, where a missing wheel, a
 * blocked import or a slow cell shows up and CPython cannot tell.
 */

interface Manifest {
  sections: { dirName: string; notebooks: { filename: string; runnable: boolean }[] }[];
}
const manifest = JSON.parse(
  readFileSync(path.join(__dirname, "../src/lib/content-manifest.json"), "utf8"),
) as Manifest;
const NOTEBOOKS = manifest.sections.flatMap((s) =>
  s.notebooks.filter((n) => n.runnable).map((n) => `${s.dirName}/notebooks/${n.filename}`),
);

interface RunReport {
  cells: number;
  executed: number;
  errors: string[];
  checks: { total: number; correct: number };
}

/**
 * The page keeps only on-screen cells in the DOM, so the finished notebook is
 * read back from the lab's own storage after a save.
 */
async function readSavedNotebook(page: Page, notebook: string): Promise<RunReport | null> {
  return page.evaluate(async (nb) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("JupyterLite Storage - /lab/");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    type Output = { output_type?: string; ename?: string; evalue?: string; text?: string | string[] };
    type Cell = { cell_type: string; source?: string | string[]; outputs?: Output[]; execution_count?: number | null };
    const saved = await new Promise<{ content?: { cells: Cell[] } } | null>((resolve) => {
      const req = db.transaction("files").objectStore("files").get(nb);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
    db.close();
    if (!saved?.content) return null;
    const join = (v: string | string[] | undefined) => ([] as string[]).concat(v ?? "").join("");
    const code = saved.content.cells.filter((c) => c.cell_type === "code" && join(c.source).trim());
    const outs = code.flatMap((c) => c.outputs ?? []);
    const checkLines = outs.map((o) => join(o.text)).join("\n").match(/\[check\][^\n]*/g) ?? [];
    return {
      cells: code.length,
      executed: code.filter((c) => c.execution_count != null).length,
      errors: outs
        .filter((o) => o.output_type === "error")
        .map((o) => `${o.ename}: ${o.evalue}`.slice(0, 200)),
      checks: {
        total: checkLines.length,
        correct: checkLines.filter((l) => /correct\./.test(l)).length,
      },
    };
  }, notebook);
}

/** Accept a kernel-selection dialog if the lab raised one. */
async function dismissDialog(page: Page): Promise<void> {
  const dialog = page.locator(".jp-Dialog");
  if (await dialog.isVisible().catch(() => false)) {
    await dialog.locator("button.jp-mod-accept").click();
  }
}

test("the manifest lists the notebooks to run", () => {
  expect(NOTEBOOKS.length).toBeGreaterThanOrEqual(40);
});

for (const notebook of NOTEBOOKS) {
  test(`notebook ${notebook}: runs top to bottom in the browser`, async ({ page, baseURL }) => {
    const { external, failed } = instrument(page, baseURL, notebook);
    await page.goto("/lab/lab/index.html?path=" + encodeURIComponent(notebook));
    await page.locator(".jp-Notebook").first().waitFor({ state: "visible", timeout: 120_000 });
    // Wait for the kernel to report Idle, as a learner who watches the status
    // bar would. A "Run All" sent while the kernel is still starting can be
    // dropped, and then no cell ever runs.
    await page
      .waitForFunction(
        () => /Idle/.test((document.querySelector("#jp-main-statusbar") ?? document.body).textContent ?? ""),
        null,
        { timeout: 180_000 },
      )
      .catch(() => {
        /* the status bar wording is not a contract; the run below still decides */
      });
    await page.waitForTimeout(1_500);
    await dismissDialog(page);
    await page.locator(".lm-MenuBar-itemLabel", { hasText: /^Run$/ }).click();
    await page.locator(".lm-Menu-itemLabel", { hasText: /^Run All Cells$/ }).click();
    await page.waitForTimeout(1_500);
    await dismissDialog(page);

    // Finished when a save shows every code cell with an execution count, or
    // when any cell has raised. Saving is what writes outputs to storage.
    let report: RunReport | null = null;
    const deadline = Date.now() + 480_000;
    while (Date.now() < deadline) {
      await page.waitForTimeout(3_000);
      await page.locator(".jp-Notebook").first().click({ position: { x: 5, y: 5 } }).catch(() => {});
      await page.keyboard.press("Control+s");
      await page.waitForTimeout(1_500);
      report = await readSavedNotebook(page, notebook);
      if (report && (report.executed === report.cells || report.errors.length > 0)) break;
    }

    expect(report, "the lab saved the notebook").not.toBeNull();
    expect(report!.errors, "no cell raised").toEqual([]);
    expect(report!.executed, "every code cell ran").toBe(report!.cells);
    expect(report!.cells).toBeGreaterThan(0);
    expect(report!.checks.correct, "no exercise check passes unsolved").toBe(0);
    expect(failed, "no request failed").toEqual([]);
    assertSameOrigin(external, notebook);
  });
}
