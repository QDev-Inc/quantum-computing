import { test, expect, type Page } from "@playwright/test";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { LAB_FIRST_START_MB, LAB_RUNTIME_FILES } from "../src/lib/lab-prefetch";
import { assertSameOrigin, instrument } from "./_support/instrument";

/**
 * Real in-browser Pyodide smokes. Each test loads the JupyterLite lab from the
 * static export at the exact URL the site links to (NotebookLink's runHref), runs a
 * browser-runnable notebook under real Pyodide + the real qcsim wheel, and asserts
 * deterministic output. This covers what the jsdom-mocked pyodide-runtime test and
 * the CPython notebook-contract test cannot: the actual browser kernel path, the
 * local-wheel install contract, and in-browser matplotlib rendering.
 *
 * Every test ALSO asserts the lab is fully same-origin: the kernel's Pyodide
 * distribution is self-hosted under /lab/static/pyodide/ and the comm wheel is bundled
 * into the local piplite index (with disablePyPIFallback), so a run makes ZERO
 * third-party requests. Before this, the kernel booted Pyodide from cdn.jsdelivr.net
 * and fetched comm from pypi.org on every start — two runtime SPOFs that bricked the
 * whole lab when a CDN was blocked/down. The external-request assertion is the guard.
 */

const nbUrl = (path: string) =>
  "/lab/lab/index.html?path=" + encodeURIComponent(path);

/**
 * Open a notebook and Run All Cells. Does only that — the caller installs the
 * request watcher first (e2e/_support/instrument.ts) and holds the logs, so the
 * name says exactly what the function does and the same-origin rationale lives
 * in one place for the whole suite.
 */
async function runAllCells(page: Page, notebookPath: string): Promise<void> {
  await page.goto(nbUrl(notebookPath));
  await page.locator(".jp-Notebook").first().waitFor({ state: "visible", timeout: 120_000 });
  // Running cells auto-starts the single Pyodide kernel (no kernel-select dialog); the
  // bootstrap at the top of the first code cell installs qcsim from the local wheel
  // before the notebook's own cells import braket.*. "^Run$" so it doesn't match the "Run All Cells" submenu
  // hover; "^Run All Cells$" so it doesn't match "Restart Kernel and Run All Cells…".
  await page.locator(".lm-MenuBar-itemLabel", { hasText: /^Run$/ }).click();
  await page.locator(".lm-Menu-itemLabel", { hasText: /^Run All Cells$/ }).click();
}

/**
 * What these files weigh on the wire: the text and wasm the CDN compresses as
 * gzip, everything else (wheels, the zipped standard library) as it is. Read
 * from the export, because the local test server's own compression is not the
 * CDN's.
 */
function transferredBytes(paths: Iterable<string>): number {
  let total = 0;
  for (const p of paths) {
    const file = path.join(__dirname, "..", "out", p);
    if (!existsSync(file) || statSync(file).isDirectory()) continue;
    const body = readFileSync(file);
    total += /\.(js|json|wasm|css|html|svg|ipynb|py)$/.test(file) ? gzipSync(body).length : body.length;
  }
  return total;
}

const outputs = (page: Page) => page.locator(".jp-OutputArea-output");

test("01-first-circuit: real Pyodide, deterministic stdout, fully same-origin", async ({
  page,
  baseURL,
}) => {
  // The waits below sum to more than the config's per-test cap (120s for the lab
  // shell, then 150 + 30 + 90 for the outputs). Without this the last one to go
  // wrong surfaces as "Test timeout exceeded" instead of the named expectation.
  test.setTimeout(420_000);

  const { external } = instrument(page, baseURL, "lab");
  const requested = new Set<string>();
  page.on("request", (req) => requested.add(decodeURIComponent(new URL(req.url()).pathname)));
  await runAllCells(page, "01-foundations/notebooks/01-first-circuit.ipynb");

  // Deterministic output of the H-circuit cell (output TEXT, not a cell index, not
  // shot-dependent counts) — proves Pyodide booted and the qcsim wheel installed.
  await expect(
    outputs(page).filter({ hasText: "Qubit count: 1" }).first()
  ).toBeVisible({ timeout: 150_000 });
  await expect(
    outputs(page).filter({ hasText: "Circuit depth: 1" }).first()
  ).toBeVisible({ timeout: 30_000 });
  // A LATE cell using ghz_state (imported `from lib.circuits`) — only appears if the
  // shared lib/ package is importable in the kernel; its lateness also confirms the
  // whole notebook executed. Guards against jupyterlite re-dropping lib/.
  await expect(
    outputs(page).filter({ hasText: "all qubits agree" }).first()
  ).toBeVisible({ timeout: 90_000 });
  await expect(outputs(page).filter({ hasText: "Traceback" })).toHaveCount(0);

  assertSameOrigin(external, "lab");

  // The lesson page tells a learner what this start downloads. This is a fresh
  // browser profile, so what it asked for is that download.
  expect([...requested]).toEqual(expect.arrayContaining([...LAB_RUNTIME_FILES]));
  const megabytes = transferredBytes(requested) / 1e6;
  console.log(`[lab first start] ${requested.size} files, ${megabytes.toFixed(1)} MB compressed`);
  expect(Math.abs(megabytes - LAB_FIRST_START_MB)).toBeLessThan(LAB_FIRST_START_MB * 0.15);
});

test("06-bloch-playground: matplotlib renders + ipywidgets degrades gracefully, fully same-origin", async ({
  page,
  baseURL,
}) => {
  // Same budget as the sibling test, for the same reason — and this is the
  // heavier of the two.
  test.setTimeout(420_000);

  // The heaviest browser path: loads numpy + the full matplotlib wheel closure
  // (pillow/fonttools/kiwisolver/contourpy/…) same-origin and renders inline plots.
  const { external } = instrument(page, baseURL, "lab");
  await runAllCells(page, "00-prereqs/notebooks/06-bloch-sphere-playground.ipynb");

  // Deterministic stdout from the famous-states table (f-string formatting, so it is
  // robust to numpy print options). Confirms numpy loaded and the notebook executed.
  await expect(
    outputs(page).filter({ hasText: /theta=0\.000\s+phi=0\.000/ }).first()
  ).toBeVisible({ timeout: 150_000 });
  // matplotlib actually rendered an inline PNG in the browser — proves the matplotlib
  // closure (incl. matplotlib-inline) loaded and executed same-origin. The CPython
  // notebook-contract test cannot observe in-browser rendering.
  await expect(outputs(page).locator("img").first()).toBeVisible({ timeout: 90_000 });
  // disablePyPIFallback degrades gracefully: `from ipywidgets import …` fails CLOSED to
  // the static grid (ipywidgets is not bundled and PyPI is disabled) instead of hanging
  // or reaching pypi.org. This is the exact graceful-degradation path the change adds.
  await expect(
    outputs(page).filter({ hasText: "ipywidgets not installed" }).first()
  ).toBeVisible({ timeout: 30_000 });
  await expect(outputs(page).filter({ hasText: "Traceback" })).toHaveCount(0);

  assertSameOrigin(external, "lab");
});

test("06 checkpointing: a simulated hybrid job fails, a second one resumes, fully same-origin", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(420_000);

  // The section 06 path, which nothing else exercises in a real browser: qcsim's
  // free parameters and shots=0 result types, its braket.jobs helpers writing
  // checkpoint files to the kernel's in-memory filesystem, and lib.jobs
  // importing and running an entry-point file inside the one Pyodide process.
  const { external } = instrument(page, baseURL, "lab");
  await runAllCells(page, "06-hybrid-jobs/notebooks/04-checkpointing.ipynb");

  // The first job ran its script and died where it was told to.
  await expect(
    outputs(page).filter({ hasText: "reason : RuntimeError: instance reclaimed at iteration 12" }).first()
  ).toBeVisible({ timeout: 240_000 });
  // The second job found the first job's checkpoint and did not start over.
  await expect(
    outputs(page).filter({ hasText: "Resumed from qaoa-attempt-1 at iteration 10; continuing at 11" }).first()
  ).toBeVisible({ timeout: 60_000 });
  await expect(
    outputs(page).filter({ hasText: "ran iterations 11 to 19" }).first()
  ).toBeVisible({ timeout: 60_000 });
  // The failed job's traceback stays in job.logs(); nothing in the notebook raised.
  await expect(outputs(page).filter({ hasText: "Traceback" })).toHaveCount(0);

  assertSameOrigin(external, "lab");
});

test("staged copy: opening saves nothing, a check survives a fresh kernel, the lesson link works", async ({
  page,
  baseURL,
  context,
}) => {
  test.setTimeout(420_000);

  // web/jupyterlite-build/prepare_notebooks.py rewrites each staged notebook for the
  // browser. These are the three things a learner meets first.
  const { external } = instrument(page, baseURL, "lab");
  await page.goto(nbUrl("01-foundations/notebooks/01-first-circuit.ipynb"));
  await page.locator(".jp-Notebook").first().waitFor({ state: "visible", timeout: 120_000 });

  // 1. An untouched notebook stays clean once the kernel has started. Its kernelspec
  //    is the Pyodide kernel's own, so the kernel has nothing to rewrite, and autosave
  //    never stores a private copy that would hide later corrections to the notebook.
  await expect(page.locator(".jp-StatusBar-TextItem", { hasText: /Python \(Pyodide\) \| Idle/ })).toBeVisible({
    timeout: 180_000,
  });
  await page.waitForTimeout(15_000);
  await expect(page.locator(".lm-TabBar-tab.jp-mod-dirty")).toHaveCount(0);

  // 2. The orientation cell's link opens the lesson on THIS origin, not production's
  //    (finalize_lab.py's click-time script), in a new tab.
  const link = page.locator(".jp-RenderedMarkdown a", { hasText: "Back to the lesson" }).first();
  const [lesson] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await expect(lesson).toHaveURL(new URL("/learn/01-foundations", baseURL).href);
  await lesson.close();

  // 3. A check cell run first, on a fresh kernel, loads the course itself and says
  //    to run from the top. Before, this was `No module named 'lib'`.
  const check = page.locator(".jp-Notebook .jp-CodeCell", { hasText: "# Check Exercise 1" }).first();
  await check.scrollIntoViewIfNeeded();
  await check.locator(".jp-InputArea-editor").click();
  await page.keyboard.press("Shift+Enter");
  await expect(
    check.locator(".jp-OutputArea-output", { hasText: "Run the notebook from the top first" })
  ).toBeVisible({ timeout: 150_000 });
  // The guard defines no exercise name, so the check cannot pass on a fresh kernel.
  await expect(check.locator(".jp-OutputArea-output", { hasText: "not attempted yet" })).toBeVisible();
  await expect(outputs(page).filter({ hasText: "Traceback" })).toHaveCount(0);

  assertSameOrigin(external, "lab");
});

test("Run All asked for while the kernel is still being fetched runs once it arrives", async ({
  page,
}) => {
  test.setTimeout(420_000);

  // The lab's service worker makes its own requests, which page.route never
  // sees. In a browser without one the lab makes them itself, so the kernel's
  // script can be held; the kernel then runs without the lab's file drive.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "serviceWorker", { value: undefined });
  });

  // JupyterLab drops a run made before the notebook has a kernel connection,
  // with no message (web/jupyterlite-build/run_when_ready.js). On a slow link
  // or a busy machine that window is seconds long, and this suite used to hit
  // it by chance: 150 s of no output, then a pass on retry. Hold the kernel's
  // own script to be inside the window every time.
  let plugin = "";
  const held: string[] = [];
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/pyodide-kernel-extension\/static\/\d+\.[^/]+\.js/, async (route) => {
    const file = new URL(route.request().url()).pathname;
    // The first chunk is the plugin that registers the kernel, part of the
    // lab's own start. Every later one is the kernel.
    plugin ||= file;
    if (file !== plugin) {
      held.push(file);
      await released;
    }
    await route.continue();
  });

  await page.goto(nbUrl("01-foundations/notebooks/01-first-circuit.ipynb"));
  await expect(
    page.locator(".jp-RenderedMarkdown a", { hasText: "Back to the lesson" }).first()
  ).toBeVisible({ timeout: 120_000 });
  await expect.poll(() => held.length, { timeout: 60_000 }).toBeGreaterThan(0);

  await page.locator(".lm-MenuBar-itemLabel", { hasText: /^Run$/ }).click();
  await page.locator(".lm-Menu-itemLabel", { hasText: /^Run All Cells$/ }).click();
  // The cells say they are queued while there is nothing to run them yet.
  await expect(page.locator(".jp-InputPrompt", { hasText: "[*]:" }).first()).toBeVisible();
  await expect(outputs(page).filter({ hasText: "Qubit count: 1" })).toHaveCount(0);

  release();
  await expect(outputs(page).filter({ hasText: "Qubit count: 1" }).first()).toBeVisible({
    timeout: 150_000,
  });

  // Every queued cell ran, once and in order, as far as this setup can go. The
  // first code cell that imports the course's library needs the file drive,
  // which needs the service worker taken away above, so Run All stops there.
  const raised = outputs(page).filter({ hasText: "Traceback" });
  await expect(raised).toHaveCount(1, { timeout: 60_000 });
  await expect(raised).toContainText("No module named 'lib'");
  // Which cell that is comes from the notebook, so adding a cell above it does
  // not fail this test.
  const cells = page.locator(".jp-Notebook .jp-CodeCell");
  const sources = await cells.locator(".jp-InputArea-editor").allTextContents();
  const ran = sources.findIndex((source) => /from lib\b/.test(source)) + 1;
  expect(ran).toBeGreaterThan(1);
  const prompts = cells.locator(".jp-InputArea .jp-InputPrompt");
  await expect
    .poll(async () => (await prompts.allTextContents()).slice(0, ran + 1))
    .toEqual([...Array.from({ length: ran }, (_, i) => `[${i + 1}]:`), "[ ]:"]);
});
