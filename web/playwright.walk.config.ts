import { defineConfig, devices } from "@playwright/test";

/**
 * The course walkthrough: a browser pass over EVERY lesson and EVERY
 * browser-runnable notebook, the way a learner meets them. It runs nightly
 * (.github/workflows/walkthrough.yml), not on each pull request: the e2e suite
 * (playwright.config.ts) samples three notebooks in a few minutes, and this
 * one runs all of them, which takes much longer.
 *
 * Same server, same static export and same rules as the e2e config: `serve`
 * with no SPA fallback and serve.json's cleanUrls:false, so a missing file is a
 * 404 and the lab's deep paths are served as written.
 */
export default defineConfig({
  testDir: "./walkthrough",
  testMatch: "**/*.walk.ts",
  timeout: 600_000,
  expect: { timeout: 15_000 },
  // One retry: a notebook that fails twice is broken, one that fails once on a
  // shared runner was starved of CPU while Pyodide booted.
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "walkthrough-report" }]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4174",
    trace: "on-first-retry",
  },
  webServer: {
    command: "npx serve out -l 4174 -c ../serve.json --no-clipboard",
    url: "http://127.0.0.1:4174/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
