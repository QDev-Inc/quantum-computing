import { test, expect } from "@playwright/test";
import {
  assertBoots,
  assertSameOrigin,
  BELL_SOLUTION,
  FIXTURE_PY_CHALLENGE,
  instrument,
  PY_TIER_CAPTION,
  SOLVED,
} from "./_support/instrument";

/**
 * End-to-end proof of the Tier-B (Pyodide) grader — the verification
 * pyodide-grader.ts's own header asks for, and the evidence rep-schema.ts's
 * tier:"py" contribution ban is predicated on. Drives the real path a learner
 * would hit: Challenge (tier:"py") → runPy → dynamic import of pyodide-grader →
 * getPyodide boots the SAME-ORIGIN Pyodide distribution (/pyodide/) + installs
 * the real qcsim wheel (/lab/files/wheels/) → the learner's free-form Braket
 * Python executes → its state vector is compared to the TS-simulated reference
 * up to global phase.
 *
 * One test, three verdicts on one booted runtime (boot is the expensive part):
 *   1. correct solution   → the exact solved literal from pyodide-grader.ts
 *   2. wrong-but-valid    → the spec's hint, and NOT an error
 *   3. no `circuit` bound → an error, proving runSerialized's fresh-namespace
 *      guard: the solved run's `circuit` may never stand in for a submission
 *      that failed to define one (the exact regression its comment warns about).
 *
 * Also asserts the whole flow is fully same-origin (zero third-party requests):
 * the grader must boot from the self-hosted /pyodide/, never the CDN fallback.
 *
 * Division of labour: this spec owns VERDICT and NAMESPACE semantics on a
 * synthetic spec no lesson ships — its fixture page
 * (src/app/e2e-fixtures/py-challenge/page.tsx) and this test move in lockstep.
 * Coverage of the tier:"py" Reps that actually reach learners belongs to
 * py-reps.e2e.ts, which drives every id in src/lib/py-reps.ts.
 */

const WRONG_BUT_VALID = "from braket.circuits import Circuit\ncircuit = Circuit().x(0)";
const NO_CIRCUIT_BOUND = "answer = 42";
const NO_CIRCUIT_COPY = "Assign your circuit to a variable named circuit.";
// Qiskit's name for CNOT, on the third line of the submission.
const RAISES_ON_LINE_3 =
  "from braket.circuits import Circuit\ncircuit = Circuit().h(0)\ncircuit.cx(0, 1)";

test("tier:py challenge: real Pyodide grades solve/wrong/error, fully same-origin", async ({
  page,
  baseURL,
}) => {
  // Four sequential grades on one boot declare more waiting (15 + 150 + 60 +
  // 60 + 60) than the config's per-test cap allows, so a late failure would
  // surface as "Test timeout exceeded" rather than as the expectation that broke.
  test.setTimeout(360_000);

  // Every fetch of the Pyodide wasm marks an interpreter BOOT; the runtime must
  // boot exactly once across all four checks or step 3's fresh-namespace proof
  // goes vacuous (a virgin interpreter has no `circuit` with or without the
  // namespace guard).
  const { external, bootFetches } = instrument(page, baseURL, "fixture");

  await page.goto(FIXTURE_PY_CHALLENGE);

  // The py-tier caption proves the spec parsed as tier:"py" BEFORE we click —
  // otherwise a schema regression could silently reroute this test to gradeTs
  // and it would "pass" without ever booting Pyodide.
  // Explicit, because this is a post-hydrate assertion: the small expect default
  // is sized for the negative guards, not for a cold runner's first paint.
  await expect(page.getByText(PY_TIER_CAPTION)).toBeVisible({ timeout: 30_000 });

  const editor = page.getByRole("textbox", { name: "Your circuit", exact: true });
  const check = page.getByRole("button", { name: "Check" });
  // The widget's outcome region is ONE always-mounted role="status" holding the
  // verdict, the interim boot notice and the schedule note (a live region has to
  // persist to be announced reliably). .first() pins it against the page shell.
  const verdict = page.getByRole("status").first();

  // 1) Correct free-form Braket Python → the grader's exact solved literal.
  await editor.fill(BELL_SOLUTION);
  await check.click();
  // The interim notice renders synchronously on click; the WASM boot that
  // follows takes seconds at minimum, so this cannot race past us. It is driven
  // by the `busy` flag in a NEUTRAL tone — never published as a verdict, which
  // is why nothing here asserts a wrong-answer skin around it.
  await expect(verdict).toContainText("Booting Python", { timeout: 15_000 });
  await expect(verdict).toContainText(SOLVED, { timeout: 150_000 });

  // 2) Wrong-but-valid Python → the spec's hint (a "wrong" verdict, not an
  // "error"). Reuses the already-booted runtime (enforced by the single-boot
  // assertion at the end — a 60s timeout alone would admit a warm re-boot).
  await editor.fill(WRONG_BUT_VALID);
  await check.click();
  await expect(verdict).toContainText("Start from Circuit().h(0)", {
    timeout: 60_000,
  });

  // 3) Fresh-namespace guard: after a SOLVED run, a submission that never
  // defines `circuit` must error — the previous run's binding may not leak in.
  await editor.fill(NO_CIRCUIT_BOUND);
  await check.click();
  // The harness reports the missing name as a typed sentinel, and the widget
  // says what to do about it. Nothing in the submission raised, so no
  // traceback and no "Line N" belong here.
  await expect(verdict).toContainText(NO_CIRCUIT_COPY, { timeout: 60_000 });
  await expect(verdict).not.toContainText("Traceback");

  // 4) A submission that DOES raise leads with the learner's own line and the
  // exception. The harness exec()s the source, so the line is counted in what
  // the learner typed (line 3 here), not in the harness wrapped around it.
  // Pyodide's and the harness's frames stay inside the closed disclosure.
  await editor.fill(RAISES_ON_LINE_3);
  await check.click();
  await expect(verdict).toContainText("Line 3: AttributeError", { timeout: 60_000 });
  await expect(verdict).toContainText("cx is the Qiskit name. Braket calls it cnot.");
  // The disclosure is a sibling of the status region, not inside it: the
  // region is atomic, so opening a disclosure in there would have the whole
  // traceback read out as a change to the verdict.
  await expect(verdict.locator("details")).toHaveCount(0);
  const trace = page.locator("details[data-python-traceback]");
  await expect(trace).not.toHaveAttribute("open", /.*/);
  await expect(trace.locator("pre")).toBeHidden();
  const announced = await verdict.innerText();
  await trace.locator("summary").click();
  await expect(trace.locator("pre")).toContainText("__grader_extract");
  expect(await verdict.innerText()).toBe(announced);
  await expect(verdict).not.toContainText("__grader_extract");

  // Exactly ONE interpreter boot across all four checks — the premise that
  // makes step 3 a real fresh-namespace proof rather than a virgin-boot alias.
  assertBoots(bootFetches, 1, "the interpreter must be cached across all four checks");

  // The entire boot + three grades made zero third-party requests: Pyodide came
  // from the self-hosted /pyodide/, the qcsim wheel from /lab/files/wheels/.
  assertSameOrigin(external, "grader");
});
