"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CodeEditor } from "@/components/code-editor";
import { PlainCodeArea, PlainTextSwitch, useEditorPlain } from "@/components/plain-code-area";
import { runPython, type RunResult } from "@/lib/pyodide-run";
import {
  isPyodideBooted,
  PY_BOOT_NOTICE,
  PY_BOOT_SLOW_NOTICE,
  PY_RUNNING_NOTICE,
  PY_RUNNING_SLOW_NOTICE,
  PY_SLOW_NOTICE_MS,
} from "@/lib/pyodide-runtime";
import { useScrollRegion } from "@/hooks/use-scroll-region";
import { useLocale } from "@/i18n";
import { runtimeNotice } from "@/lib/python-notice";
import { PythonErrorView, PythonTraceback } from "./python-error-view";
import { sourceHash } from "@/lib/kept-work";
import { useKeptSource } from "./use-kept-work";
import {
  cardShell,
  EyebrowLabel,
  PlayIcon,
} from "./widget-ui";

/**
 * A live Python sandbox rendered from a ```runnable fenced block. The learner
 * edits real Braket-style Python in a Monaco editor and clicks Run; the code
 * executes in-browser via the shared Pyodide runtime (qcsim wheel installed), and
 * stdout/errors stream into the output panel. No backend, no login.
 *
 * Edits are kept in this browser (kept-work), so a reload opens on the
 * learner's last version; "Reset to starter" puts the lesson's code back. A
 * cell has no id of its own, so it is keyed by a hash of its starter: a cell
 * the lesson has since changed starts from the new starter.
 */
export function RunnableEditor({
  source,
  persist = true,
}: {
  source: string;
  /** false for the /e2e-fixtures page: nothing is read from or written to storage. */
  persist?: boolean;
}) {
  const { t } = useLocale();
  const kept = useKeptSource({
    kind: "run",
    id: sourceHash(source),
    fit: sourceHash(source),
    starter: source,
    enabled: persist,
  });
  const { code, setCode } = kept;
  // Monaco or a plain textarea, one choice for every cell in this browser.
  const [plain, setPlain] = useEditorPlain();
  const [result, setResult] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);
  // Whether the CURRENT wait includes an interpreter boot (asked at click time,
  // structurally — see isPyodideBooted). Runs 2..N of a session boot nothing and
  // finish in milliseconds, so promising "first run takes a few seconds" there
  // described something that was not happening.
  const [booting, setBooting] = useState(true);
  // Set once the wait outlives PY_SLOW_NOTICE_MS, so the copy escalates instead
  // of sitting. The waits behind it are real: 30s for a runaway loop, up to 150s
  // if both boot origins stall.
  const [slow, setSlow] = useState(false);
  // Bumped on every run and on reset; a run only commits its result if its token
  // is still current, so resetting (or re-running) discards a stale in-flight run.
  const runToken = useRef(0);

  const run = async () => {
    const token = ++runToken.current;
    setBooting(!isPyodideBooted());
    setSlow(false);
    setBusy(true);
    setResult(null);
    try {
      const r = await runPython(code);
      if (runToken.current === token) setResult(r);
    } finally {
      // Unconditional, unlike the result commit: `busy` tracks whether the
      // interpreter is occupied, not whether this component still wants the
      // answer. Run is disabled while busy, so at most one run is ever in
      // flight and no stale settle can clear a newer run's busy state.
      setBusy(false);
    }
  };

  /**
   * Reset restores the source and clears the panel. It deliberately does NOT
   * clear `busy`: there is no way to cancel an in-flight run (the interpreter is
   * a shared worker, and interrupting it means terminating the worker), so
   * re-enabling Run would only queue the next run behind the abandoned one on
   * the module-global FIFO — the learner would watch a trivial snippet hang for
   * the remainder of the first run's 30s budget and then be told an "earlier
   * run timed out". Leaving Run disabled until the run actually settles is the
   * state that already exists, told honestly.
   */
  const reset = () => {
    runToken.current++;
    kept.reset();
    setResult(null);
  };

  // Arms the escalation while a run is in flight (`slow` is cleared by `run`
  // itself, not here — a synchronous setState in an effect body cascades).
  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setSlow(true), PY_SLOW_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [busy]);

  // One three-state machine, derived once. Every branch below (border, status
  // dot, panel visibility, panel body) reads this rather than re-deriving its
  // own split from `busy`/`result`.
  const phase: "idle" | "running" | "ok" | "error" = busy
    ? "running"
    : result?.error
      ? "error"
      : result
        ? "ok"
        : "idle";
  const showOutput = phase !== "idle";

  const notice = runtimeNotice(
    t,
    booting
      ? slow
        ? PY_BOOT_SLOW_NOTICE
        : PY_BOOT_NOTICE
      : slow
        ? PY_RUNNING_SLOW_NOTICE
        : PY_RUNNING_NOTICE,
  );

  // Tracebacks and long print lines overflow horizontally, so the panel is a
  // scroll region: the house measure-then-expose hook adds the tab stop and
  // focus ring only when it actually overflows. It goes on a WRAPPER, not on
  // the <pre> — the <pre> is the live region (role="status") and cannot also
  // carry role="region".
  const outputScroll = useScrollRegion<HTMLDivElement>(t("widgets.runnable.outputRegion"));
  // The card is a group named by its eyebrow, like every widget card, so an
  // agent can scope "Run" and the output to this cell when a lesson has several.
  const titleId = `${useId()}-title`;

  return (
    <div role="group" aria-labelledby={titleId} className={`not-prose my-8 overflow-hidden ${cardShell}`}>
      {/* Live-cell accent ribbon — marks this as runnable, not a static block. */}
      <div
        aria-hidden="true"
        className="h-0.5 bg-gradient-to-r from-accent via-accent/40 to-accent/10"
      />

      {/* py-3 (not py-2.5) is the activity-card header recipe challenge, quiz,
          predict, debug and review-card all render; this row used to be 4px
          shorter than its siblings in the same lesson. */}
      {/* Wraps below sm: "Reset to starter" and Run drop to their own line
          instead of squeezing the eyebrow into three. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-(--bd) px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <EyebrowLabel strong id={titleId}>
            {t("widgets.runnable.eyebrow")}
          </EyebrowLabel>
          <span className="rounded-chip border border-(--bd) bg-(--field) px-1.5 py-0.5 font-mono text-[10px] text-caption">
            python
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <PlainTextSwitch plain={plain} onChange={setPlain} />
          <button
            type="button"
            onClick={reset}
            className="whitespace-nowrap rounded-control px-2.5 py-1 text-xs font-medium text-caption hover:text-(--ink) interactive focus-ring"
          >
            {t("keep.resetStarter")}
          </button>
          <button
            type="button"
            onClick={run}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-control surface-accent px-3.5 py-1.5 text-sm font-medium interactive focus-ring disabled:opacity-60"
          >
            {busy ? (
              <>
                <Spinner />
                {t("widgets.runnable.running")}
              </>
            ) : (
              <>
                <PlayIcon />
                {t("widgets.runnable.run")}
              </>
            )}
          </button>
        </div>
      </div>

      {plain ? (
        <PlainCodeArea value={code} onChange={setCode} />
      ) : (
        <CodeEditor value={code} onChange={setCode} language="python" />
      )}
      {kept.note === "restored" && (
        <p data-kept-source className="border-t border-(--bd) px-4 py-2 text-xs text-caption">
          {t("keep.restoredSource")}
        </p>
      )}

      {/* The output panel's live region stays mounted (sr-only when idle) so a
          screen reader announces results as they appear, not just when the box
          is first inserted. */}
      <div className={showOutput ? "border-t border-(--bd)" : ""}>
        {showOutput && (
          <div className="flex items-center gap-2 bg-(--field) px-4 pt-3 sm:px-5">
            <StatusDot phase={phase} />
            {/* The heading names the outcome. A failed run used to sit under
                "Output" too, told apart only by the tone of the dot. */}
            <span className={phase === "error" ? "eyebrow eyebrow-warm" : "eyebrow eyebrow-mut"}>
              {phase === "error" ? t("python.errorHeading") : t("python.outputHeading")}
            </span>
          </div>
        )}
        <div
          {...outputScroll.regionProps}
          className={
            showOutput
              ? `${outputScroll.regionProps.className} bg-(--field) px-4 pb-4 pt-2 sm:px-5`
              : "sr-only"
          }
        >
          {/* A <div>, not the <pre> it was: a failed run lays its error out
              in paragraphs. The printed output keeps its own <pre> inside. */}
          <div role="status" aria-live="polite" className="font-mono text-[13px] leading-relaxed">
            {phase === "running" ? (
              <span className="text-caption">{notice}</span>
            ) : result ? (
              <Output result={result} />
            ) : null}
          </div>
          {/* Outside the live region, so opening it is not announced as a
              change to the result (see PythonTraceback). */}
          {phase === "error" && result?.python && (
            <PythonTraceback info={result.python} className="mt-2" />
          )}
        </div>
      </div>
    </div>
  );
}

function Output({ result }: { result: RunResult }) {
  const { t } = useLocale();
  if (result.error) {
    return (
      <>
        {/* What the code printed before it failed stays above the error. */}
        {result.output && <pre className="m-0 mb-2 text-(--mut)">{result.output}</pre>}
        {result.python ? (
          <PythonErrorView info={result.python} />
        ) : (
          // Not a traceback (a watchdog stop, a boot failure): the message is
          // already written for the learner.
          <pre className="m-0 whitespace-pre-wrap text-warm-dark">{runtimeNotice(t, result.error)}</pre>
        )}
      </>
    );
  }
  if (!result.output) {
    return <span className="text-caption">{t("widgets.runnable.noOutput")}</span>;
  }
  return <pre className="m-0 text-(--ink)">{result.output}</pre>;
}

function StatusDot({ phase }: { phase: "running" | "ok" | "error" }) {
  return (
    <span
      aria-hidden="true"
      className={`h-1.5 w-1.5 rounded-full ${
        phase === "error" ? "bg-warm" : "bg-accent"
      } ${phase === "running" ? "animate-pulse motion-reduce:animate-none" : ""}`}
    />
  );
}

function Spinner() {
  return (
    <svg
      className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}
