"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { hintTiers, parseChallenge } from "@/lib/challenge-schema";
import { gradeTs, gradedQubits, type GradeResult } from "@/lib/challenge-grade";
import { gradeCardIfDue, setCardContent } from "@/lib/review-store";
import { useCardLocation } from "@/lib/chapter-location";
import { markPeeked, wasPeeked } from "@/lib/review-peek";
import { markAttempted } from "@/lib/check-attempts";
import { challengeCardId, ratingForSolve, challengeReviewAnswer } from "@/lib/challenge-review";
import { nextIntervalDays } from "@/lib/review-schedule";
import { recordBest, getBest } from "@/lib/skill-measure";
import { usePersistentSolved } from "./use-persistent-solved";
import { fitHash } from "@/lib/kept-work";
import { useKeptSource } from "./use-kept-work";
import { useLocale } from "@/i18n";
import { PlaygroundLink } from "./playground-link";
import { PythonErrorView, PythonTraceback } from "./python-error-view";
import {
  BestGatesNote,
  CheckIcon,
  cardShell,
  DslSyntaxNote,
  ErrorCard,
  EyebrowLabel,
  KeptDueNote,
  NextStep,
  ScheduleNote,
  secondaryActionClass,
  ShowNextStep,
  StateCompare,
  VERDICT_LABEL,
  VERDICT_STYLES,
  VerdictBadge,
} from "./widget-ui";

/**
 * A self-checking coding challenge rendered from a ```qchallenge fenced block.
 * The learner writes a circuit in the shared qsim DSL and clicks Check; Tier-A
 * grading runs entirely in-browser via the qcsim-parity kernel, comparing the
 * resulting state vector to the target up to global phase. No backend, no login.
 * Tier "py" defers to the Pyodide grader (free-form Braket Python), loaded
 * lazily only when such a challenge is checked.
 */

export function Challenge({
  source,
  surface = "lesson",
  persist = true,
}: {
  source: string;
  /**
   * "review" when mounted on /review: the persistent solved-once-ever badge is
   * suppressed (this surface is asking for a fresh re-attempt, so "Solved"
   * would claim the review is already done) and the schedule note drops the
   * "Added to your review" phrasing — the card is already there.
   */
  surface?: "lesson" | "review";
  /**
   * false for non-curriculum mounts (the /e2e-fixtures pages): grading still
   * works, but NOTHING is written to localStorage — no card content on mount,
   * no FSRS card or solved flag on solve. Without this, anyone who visits or
   * solves a fixture gets phantom qc:* keys that the additive cross-device
   * sync then replicates to every device forever (there is no card deletion).
   */
  persist?: boolean;
}) {
  const { t } = useLocale();
  // The chapter this card sits in, recorded with its content (never on /review).
  const locate = useCardLocation(surface);
  const parsed = useMemo(() => parseChallenge(source), [source]);
  const spec = parsed.spec;

  const cardId = challengeCardId(spec?.id ?? "invalid");
  // The editor's text is kept in this browser (kept-work), so a reload opens
  // on the learner's last version. Lesson only: /review and the fixture pages
  // neither read nor write it. While the card is due, a version from before
  // the due day is held back and offered on request (see kept-work).
  const kept = useKeptSource({
    kind: "challenge",
    id: spec?.id ?? "",
    fit: fitHash(spec?.starter, spec?.target.program, spec?.tier, spec?.qubits, spec?.allowedGates),
    starter: spec?.starter ?? "",
    cardId,
    enabled: persist && surface === "lesson" && !!spec,
  });
  const { code, setCode } = kept;
  const [resetNote, setResetNote] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);
  // Pyodide is booting/running. This is a UI LIFECYCLE state, deliberately kept
  // out of `result`: GradeStatus is the grader's verdict vocabulary, and the
  // boot notice used to be published as a fabricated `{status:"wrong"}`, which
  // painted a pre-grade loading message in the warm "not quite" tone — and flipped
  // an already-solved learner's green panel to amber before grading even started.
  const [busy, setBusy] = useState(false);
  const [solved, markSolved] = usePersistentSolved(
    "challenge",
    spec?.id ?? "invalid",
    persist
  );
  const editorId = useId();
  const promptId = `${editorId}-prompt`;
  const gatesId = `${editorId}-gates`;
  const tierNoteId = `${editorId}-tier`;
  const syntaxId = `${editorId}-syntax`;

  const wrongAttempts = useRef(0);
  // Misses since the last solve, as state: it decides which hint tier shows.
  // (wrongAttempts is the same count as a ref, read at grading time.)
  const [misses, setMisses] = useState(0);
  // "Show the next step" was pressed: the recipe shows before the second miss.
  const [recipeAsked, setRecipeAsked] = useState(false);
  // The recipe was asked for since the last Check: it takes focus as it
  // appears, because the button that asked leaves the page.
  const [recipeFocus, setRecipeFocus] = useState(false);
  const [scheduled, setScheduled] = useState<number | null>(null);
  // Whether that grade was made after the answer was shown (see review-peek).
  const [gradedAssisted, setGradedAssisted] = useState(false);
  // The shortest-solution skill measurement: this solve's gate count + the
  // personal best (which this solve may have just lowered).
  const [solvedGates, setSolvedGates] = useState<number | null>(null);
  const [bestGates, setBestGates] = useState<number | null>(null);

  // Cache the challenge's content — including the raw fence source — so /review
  // can re-mount this exact challenge as a LIVE re-attempt (falling back to a
  // recall card for content cached before `kind`/`source` existed).
  useEffect(() => {
    if (spec && persist) {
      setCardContent(cardId, {
        prompt: spec.prompt,
        answer: challengeReviewAnswer(spec.target.program, t),
        kind: "challenge",
        source,
        ...locate(),
      });
    }
  }, [spec, cardId, source, persist, locate, t]);

  if (!spec) {
    return <ErrorCard label="challenge" message={parsed.error} className="my-8" />;
  }

  const apply = (r: GradeResult, checked: string) => {
    setResult(r);
    setRecipeFocus(false);
    setResetNote(false);
    if (r.status !== "solved") {
      // Retire the previous solve's banners. Both render on a bare non-null
      // check, so without this a follow-up miss printed "Not quite …" directly
      // above "Added to your review" and "Solved in 2 gates" — the card claiming
      // the same attempt both failed and succeeded. The widget's own copy invites
      // exactly that follow-up ("Can you match it?"), and /review mounts this
      // widget precisely for a fresh re-attempt.
      setScheduled(null);
      setSolvedGates(null);
    }
    if (r.status === "wrong") {
      // Only a genuine wrong answer counts toward difficulty; an "error" (parse,
      // disallowed gate, or an empty editor) is a malformed attempt, not a
      // wrong answer.
      wrongAttempts.current += 1;
      setMisses((m) => m + 1);
      // An answer was graded: the check counts as tried, wherever it stands
      // with the schedule (which a miss here does not touch).
      if (persist) markAttempted(cardId);
    } else if (r.status === "solved") {
      if (persist) {
        // Read before grading: grading moves the due window the mark belongs to.
        // So is text carried over from before the due day: the card can come
        // due while a restored solution sits in the editor.
        const assisted = wasPeeked(cardId) || kept.carriedOver();
        const graded = gradeCardIfDue(cardId, ratingForSolve(wrongAttempts.current, assisted));
        if (graded) {
          setScheduled(nextIntervalDays(graded));
          setGradedAssisted(assisted);
        }
        markSolved();
        if (r.metrics) {
          recordBest(cardId, { gates: r.metrics.gates });
          setSolvedGates(r.metrics.gates);
          setBestGates(getBest(cardId)?.gates ?? r.metrics.gates);
        }
      }
      // The text that was graded, marked as an answer. After the grade, so
      // the record is not older than the card it belongs to.
      kept.markSolved(checked);
      wrongAttempts.current = 0;
      setMisses(0);
      setRecipeAsked(false);
    }
  };

  const runPy = async () => {
    setBusy(true);
    // `result` is deliberately NOT touched here: a run in flight must not
    // recolour the verdict the learner is still reading. The boot notice renders
    // from `busy` instead, in the neutral tone (see the status region below).
    try {
      const { gradePy } = await import("@/lib/pyodide-grader");
      apply(await gradePy(code, spec, t), code);
    } catch (e) {
      setResult({ status: "error", message: t("widgets.grade.graderFailed", { error: (e as Error).message }) });
    } finally {
      setBusy(false);
    }
  };

  const onCheck = () => {
    // Guards double-submit without `disabled`, which would blur the button the
    // learner just pressed (a disabled control is not focusable) and drop focus
    // to <body> for the whole multi-second Pyodide boot, with nothing to restore
    // it. aria-busy carries the state to AT instead.
    if (busy) return;
    if (spec.tier === "py") {
      void runPy();
      return;
    }
    apply(gradeTs(code, spec, t), code);
  };

  const onReset = () => {
    kept.reset();
    setResult(null);
    setSolvedGates(null);
    setScheduled(null);
    setResetNote(true);
  };

  const showSolved = (surface !== "review" && solved) || result?.status === "solved";

  // Two tiers: the nudge is the miss's own message, and the recipe follows on
  // the second miss or on request. A fence with one hint has no second tier.
  const tiers = hintTiers(spec);
  const missed = result?.status === "wrong";
  const hasSecondTier = missed && tiers.nudge !== undefined && tiers.recipe !== undefined;
  const recipeShown = hasSecondTier && (misses >= 2 || recipeAsked);

  // Only describe what is actually rendered — a dangling aria-describedby id is
  // ignored by some AT and reads as an empty description in others.
  const hasAllowedGates = (spec.allowedGates?.length ?? 0) > 0;
  const isPy = spec.tier === "py";
  const describedBy =
    [promptId, hasAllowedGates ? gatesId : null, isPy ? tierNoteId : syntaxId]
      .filter(Boolean)
      .join(" ");

  return (
    <div
      role="group"
      aria-labelledby={`${editorId}-title ${promptId}`}
      className={`not-prose my-8 overflow-hidden ${cardShell}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-(--bd) px-4 py-3 sm:px-5">
        <EyebrowLabel strong as="h3" id={`${editorId}-title`}>
          {t("widgets.challenge.eyebrow")}
        </EyebrowLabel>
        {showSolved && (
          <VerdictBadge tone="accent">{t("widgets.verdict.solved")}</VerdictBadge>
        )}
      </div>

      <div className="px-4 py-4 sm:px-5">
        <p id={promptId} className="text-[0.95rem] leading-relaxed text-(--ink)">
          {spec.prompt}
        </p>

        {hasAllowedGates && (
          <p id={gatesId} className="mt-2 text-xs text-caption">
            {t("widgets.common.allowedGates")}{" "}
            <span className="font-mono text-(--mut)">
              {spec.allowedGates!.join(", ")}
            </span>
          </p>
        )}

        <label htmlFor={editorId} className="sr-only">
          {t("reps.yourCircuit")}
        </label>
        <textarea
          id={editorId}
          value={code}
          spellCheck={false}
          // The same four attributes Monaco sets on its own textarea (the repo's
          // other Python input). spellCheck alone does NOT stop iOS/Android
          // auto-capitalization, autocorrect, or smart quotes — and this field
          // takes free-form Braket Python on the py tier, where a capitalized
          // `From` or a curly quote comes back as "Your code raised: invalid
          // syntax", blaming the learner for the keyboard.
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          // The DSL tier names its notation in the empty box; the py tier
          // ships a starter, so its placeholder never shows.
          placeholder={isPy ? undefined : t("reps.dslPlaceholder")}
          // The prompt is the field's description; the gate whitelist is a HARD
          // submission constraint (gradeTs returns an error verdict, not a wrong
          // answer) and the py note is the only signal that this field wants
          // Python rather than the DSL. All three were unassociated siblings, so
          // a learner tabbing straight to the field heard none of them.
          aria-describedby={describedBy}
          onChange={(e) => {
            setCode(e.target.value);
            // The verdict and the gate-count caption described the OLD code, so
            // they become false claims the moment the learner types — worst
            // after a solve, where the card would keep asserting "Correct" over
            // a circuit the grader never saw. (Mirrors debug-circuit's and
            // bloch-target's stale-readout clears.) The persistent solved-once-
            // ever badge is NOT cleared: it is set-once by design.
            if (result !== null) setResult(null);
            if (solvedGates !== null) setSolvedGates(null);
            if (scheduled !== null) setScheduled(null);
            if (resetNote) setResetNote(false);
          }}
          rows={Math.max(3, code.split("\n").length + 1)}
          className="mt-3 w-full rounded-control border border-(--bd) bg-(--field) px-3 py-2.5 font-mono text-sm text-(--ink) placeholder:text-(--text-tertiary) focus-ring resize-y"
        />
        {!isPy && <DslSyntaxNote id={syntaxId} />}
        {kept.note === "restored" && (
          <p data-kept-source className="mt-2 text-xs text-caption">
            {t("keep.restoredSource")}
          </p>
        )}
        {kept.note === "due" && <KeptDueNote solved onShow={kept.showKept} />}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onCheck}
            // Not `disabled`: see onCheck. The control stays focusable so a
            // keyboard learner is not dumped at the top of the document for the
            // whole boot; onCheck's early return is the double-submit guard.
            aria-busy={busy}
            className={`inline-flex items-center gap-1.5 rounded-control surface-accent px-3 py-1.5 text-sm font-medium interactive focus-ring ${
              busy ? "opacity-60" : ""
            }`}
          >
            <CheckIcon />
            {t("widgets.common.check")}
          </button>
          <button
            type="button"
            onClick={onReset}
            className={secondaryActionClass.replace("px-4", "px-3")}
          >
            {t("keep.resetStarter")}
          </button>
          {spec.tier === "py" && (
            <span id={tierNoteId} className="text-xs text-caption">
              {t("widgets.challenge.tierNote")}
            </span>
          )}
        </div>

        {/* Persistent outcome region — the verdict, the interim boot notice and
            the schedule note all announce by TEXT SWAP inside one always-mounted
            role="status" (mounting a fresh region per verdict is not reliably
            announced; the same fix debug-circuit/bloch-target/predict carry). */}
        <div role="status">
          {result && (
            <div
              className={`mt-3 rounded-control px-3.5 py-3 text-sm leading-relaxed ${VERDICT_STYLES[result.status]}`}
            >
              <EyebrowLabel strong className="mb-2 block">
                {t(VERDICT_LABEL[result.status])}
              </EyebrowLabel>
              {result.reason === "empty" ? (
                t("reps.emptyProgram")
              ) : result.reason === "no-circuit" ? (
                t("python.noCircuit")
              ) : result.python ? (
                <PythonErrorView info={result.python} />
              ) : (
                // Whitespace-preserving: a grader message can be several lines
                // (a watchdog notice, a traceback this could not read), and as
                // plain prose they ran together into one paragraph.
                <span className="whitespace-pre-wrap">{result.message}</span>
              )}
              {recipeShown && (
                <NextStep
                  takeFocus={recipeFocus}
                  // On /review the recipe is a shown answer, like "Stuck? Show
                  // a correct answer": the solve after it is graded "again".
                  onShow={surface === "review" && persist ? () => markPeeked(cardId) : undefined}
                >
                  {tiers.recipe}
                </NextStep>
              )}
            </div>
          )}

          {!result && resetNote && (
            <p className="mt-3 text-sm text-caption">{t("keep.resetDone")}</p>
          )}

          {busy && (
            // Neutral tone, matching the runnable editor's identical copy. This
            // is a loading state, never a verdict — it must not be tinted warm.
            <p className="mt-3 text-sm text-caption">
              {t("widgets.py.booting")}
            </p>
          )}

          {scheduled !== null && (
            <ScheduleNote days={scheduled} surface={surface} assisted={gradedAssisted} />
          )}

          {solvedGates !== null && (
            <BestGatesNote verb="Solved" gates={solvedGates} best={bestGates} />
          )}
        </div>

        {/* A sibling of the status region, not a child: opening it must not
            be announced as a change to the verdict (see PythonTraceback). */}
        {result?.python && <PythonTraceback info={result.python} className="mt-2 px-3.5" />}
        {hasSecondTier && !recipeShown && (
          <ShowNextStep
            onClick={() => {
              setRecipeAsked(true);
              setRecipeFocus(true);
            }}
          />
        )}
        {missed && result.states && <StateCompare {...result.states} />}
        {/* The circuit just checked. Editing it clears `result`, and the link. */}
        {surface === "lesson" && !isPy && result && result.status !== "error" && (
          <p className="mt-3">
            <PlaygroundLink source={code} qubits={gradedQubits(result)} />
          </p>
        )}
      </div>
    </div>
  );
}
