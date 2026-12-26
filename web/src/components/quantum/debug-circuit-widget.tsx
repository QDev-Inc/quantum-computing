"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";
import { hintTiers } from "@/lib/challenge-schema";
import { debugTruth, gradeDebug } from "@/lib/debug-circuit-grade";
import { gradedQubits, type GradeResult } from "@/lib/challenge-grade";
import { gradeCardIfDue, setCardContent } from "@/lib/review-store";
import { useCardLocation } from "@/lib/chapter-location";
import { markPeeked, wasPeeked } from "@/lib/review-peek";
import { markAttempted } from "@/lib/check-attempts";
import { cardIdFor, ratingForSolve, challengeReviewAnswer } from "@/lib/challenge-review";
import { nextIntervalDays } from "@/lib/review-schedule";
import { recordBest, getBest } from "@/lib/skill-measure";
import { usePersistentSolved } from "./use-persistent-solved";
import { fitHash } from "@/lib/kept-work";
import { useKeptSource } from "./use-kept-work";
import { useLocale } from "@/i18n";
import { PlaygroundLink } from "./playground-link";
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
  ShowNextStep,
  StateCompare,
  VERDICT_LABEL,
  VERDICT_STYLES,
  VerdictBadge,
} from "./widget-ui";

/**
 * A debug-a-circuit Rep rendered from a ```qdebug fenced block. The editor is
 * PREFILLED with a broken circuit; the learner repairs it and clicks Check.
 * Grading is the challenge kernel (state equality up to global phase) with a
 * debug-specific diagnostic: an answer still state-equal to the original
 * broken circuit is told "you haven't changed the bug yet" instead of burning
 * the hint. Retryable like a challenge, so a solve rates via ratingForSolve
 * (clean first Check "good", any genuine miss first "hard").
 */

export function DebugCircuitWidget({
  source,
  surface = "lesson",
}: {
  source: string;
  /**
   * "review" when mounted on /review: the persistent solved-once-ever badge is
   * suppressed (this surface asks for a fresh re-attempt) and the schedule
   * note reads "Reviewed" instead of "Added to your review".
   */
  surface?: "lesson" | "review";
}) {
  const { t } = useLocale();
  // The chapter this card sits in, recorded with its content (never on /review).
  const locate = useCardLocation(surface);
  const parsed = useMemo(() => parseDebugCircuit(source), [source]);
  const spec = parsed.spec;
  // Author-time validation + both reference states, computed once per spec.
  const truth = useMemo(() => (spec ? debugTruth(spec) : undefined), [spec]);

  const cardId = cardIdFor("debug", spec?.id ?? "invalid");
  // The editor's text is kept in this browser (kept-work), so a reload opens
  // on the learner's last version. Lesson only: /review neither reads nor
  // writes it. While the card is due, a version from before the due day is
  // held back and offered on request (see kept-work).
  const kept = useKeptSource({
    kind: "debug",
    id: spec?.id ?? "",
    fit: fitHash(spec?.broken.program, spec?.target.program, spec?.qubits, spec?.allowedGates),
    starter: spec?.broken.program ?? "",
    cardId,
    enabled: surface === "lesson" && !!spec,
  });
  const { code, setCode } = kept;
  const [result, setResult] = useState<GradeResult | null>(null);
  const [resetNote, setResetNote] = useState(false);
  // Session-sticky solve so a post-solve Reset on /review can't un-complete
  // the badge while the "Reviewed" schedule note (accurately) stands.
  const [sessionSolved, setSessionSolved] = useState(false);
  const [solved, markSolved] = usePersistentSolved("debug", spec?.id ?? "invalid");
  const editorId = useId();
  const syntaxId = `${editorId}-syntax`;

  // Miss counter in SESSIONSTORAGE, not a ref and not localStorage: a ref
  // resets on reload (Check wrong N times, reload, paste the fix -> a
  // laundered "good"), while a localStorage qc:* key would enter the ADDITIVE
  // cross-device sync and resurrect cleared counters from the server copy.
  // sessionStorage survives the reload that constitutes the laundering move,
  // never syncs, and expires with the tab.
  const attemptsKey = `qc-session:attempts:${cardId}`;
  const readAttempts = () => {
    try {
      return Number(sessionStorage.getItem(attemptsKey)) || 0;
    } catch {
      return 0;
    }
  };
  // Misses that changed the state, since the last fix: they pick the hint
  // tier. A Check of the unchanged bug gets its own message and spends none.
  const [misses, setMisses] = useState(0);
  const [recipeAsked, setRecipeAsked] = useState(false);
  // The recipe was asked for since the last Check: it takes focus as it
  // appears, because the button that asked leaves the page.
  const [recipeFocus, setRecipeFocus] = useState(false);
  const [scheduled, setScheduled] = useState<number | null>(null);
  // Whether that grade was made after the answer was shown (see review-peek).
  const [gradedAssisted, setGradedAssisted] = useState(false);
  const [solvedGates, setSolvedGates] = useState<number | null>(null);
  const [bestGates, setBestGates] = useState<number | null>(null);

  // Cache content — including the raw fence source — so /review can re-mount
  // this exact Rep as a LIVE re-attempt. The recall answer reuses the
  // challenge formatter: for a debug Rep too, "the answer" IS a correct
  // circuit, collapsed onto one inline-code line.
  useEffect(() => {
    if (spec && truth && !truth.error) {
      setCardContent(cardId, {
        prompt: spec.prompt,
        answer: challengeReviewAnswer(spec.target.program, t),
        kind: "debug",
        source,
        ...locate(),
      });
    }
  }, [spec, truth, cardId, source, locate, t]);

  if (!spec || !truth) {
    return (
      <ErrorCard label="debug" message={parsed.error} className="my-8" />
    );
  }
  if (truth.error) {
    return (
      <ErrorCard label="debug" message={truth.error} className="my-8" />
    );
  }

  const onCheck = () => {
    const r = gradeDebug(code, spec, truth, t);
    setResult(r);
    setRecipeFocus(false);
    setResetNote(false);
    if (r.status === "wrong" && r.reason !== "unchanged") setMisses((m) => m + 1);
    if (r.status === "solved") {
      setMisses(0);
      setRecipeAsked(false);
    }
    if (r.status === "wrong") {
      // Only a genuine wrong answer counts toward difficulty: an "error"
      // (parse or disallowed gate) is a malformed attempt, and a Check of the
      // UNTOUCHED seed is reproducing the symptom, not answering — neither
      // may push the eventual clean fix from "good" to "hard".
      if (code !== spec.broken.program) {
        // An answer was graded: the check counts as tried. The schedule is
        // not touched by a miss here.
        markAttempted(cardId);
        try {
          sessionStorage.setItem(attemptsKey, String(readAttempts() + 1));
        } catch {
          /* storage unavailable — difficulty inference degrades gracefully */
        }
      }
    } else if (r.status === "solved") {
      // Read before grading: grading moves the due window the mark belongs to.
      // So is text carried over from before the due day: the card can come
      // due while a restored fix sits in the editor.
      const assisted = wasPeeked(cardId) || kept.carriedOver();
      const graded = gradeCardIfDue(cardId, ratingForSolve(readAttempts(), assisted));
      if (graded) {
        setScheduled(nextIntervalDays(graded));
        setGradedAssisted(assisted);
      }
      try {
        sessionStorage.removeItem(attemptsKey);
      } catch {
        /* ignore */
      }
      setSessionSolved(true);
      markSolved();
      // The text that was graded, marked as an answer.
      kept.markSolved(code);
      if (r.metrics) {
        recordBest(cardId, { gates: r.metrics.gates });
        setSolvedGates(r.metrics.gates);
        setBestGates(getBest(cardId)?.gates ?? r.metrics.gates);
      }
    }
  };

  // Restore the original buggy circuit after the editor gets mangled. Keeps
  // the miss counter — a reset is part of the same struggle, not a fresh
  // session. The note swaps into the persistent status region so screen
  // readers hear the restore (a removed/unmounted verdict is never announced).
  const onReset = () => {
    kept.reset();
    setResult(null);
    setResetNote(true);
    setSolvedGates(null); // clear the "Fixed in N gates" caption with the verdict
  };

  const showSolved =
    (surface !== "review" && solved) || sessionSolved || result?.status === "solved";

  // As on a challenge: the nudge is the miss's message, the recipe follows on
  // the second miss or on request.
  const tiers = hintTiers(spec);
  const missed = result?.status === "wrong";
  const hasSecondTier =
    missed &&
    result.reason !== "unchanged" &&
    tiers.nudge !== undefined &&
    tiers.recipe !== undefined;
  const recipeShown = hasSecondTier && (misses >= 2 || recipeAsked);

  return (
    <div
      role="group"
      aria-labelledby={`${editorId}-title ${editorId}-prompt`}
      className={`not-prose my-8 overflow-hidden ${cardShell}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-(--bd) px-4 py-3 sm:px-5">
        <EyebrowLabel strong as="h3" id={`${editorId}-title`}>
          {t("widgets.debug.eyebrow")}
        </EyebrowLabel>
        {showSolved && (
          <VerdictBadge tone="accent">{t("widgets.verdict.fixed")}</VerdictBadge>
        )}
      </div>

      <div className="px-4 py-4 sm:px-5">
        <p id={`${editorId}-prompt`} className="text-[0.95rem] leading-relaxed text-(--ink)">
          {spec.prompt}
        </p>

        {spec.allowedGates && spec.allowedGates.length > 0 && (
          <p className="mt-2 text-xs text-caption">
            {t("widgets.common.allowedGates")}{" "}
            <span className="font-mono text-(--mut)">
              {spec.allowedGates.join(", ")}
            </span>
          </p>
        )}

        <label htmlFor={editorId} className="sr-only">
          {t("widgets.debug.editorLabel")}
        </label>
        <textarea
          id={editorId}
          value={code}
          spellCheck={false}
          // As in challenge.tsx: phone keyboards otherwise capitalize and
          // autocorrect gate lines.
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          placeholder={t("reps.dslPlaceholder")}
          aria-describedby={syntaxId}
          onChange={(e) => {
            setCode(e.target.value);
            // The verdict described the OLD code — especially "you haven't
            // changed the bug yet", which becomes a false claim the moment
            // the learner types (mirrors bloch-target's stale-readout clear).
            if (result !== null) setResult(null);
            if (resetNote) setResetNote(false);
            if (solvedGates !== null) setSolvedGates(null); // clear the stale "Fixed in N" caption
          }}
          rows={Math.max(3, code.split("\n").length + 1)}
          className="mt-3 w-full rounded-control border border-(--bd) bg-(--field) px-3 py-2.5 font-mono text-sm text-(--ink) placeholder:text-(--text-tertiary) focus-ring resize-y"
        />
        <DslSyntaxNote id={syntaxId} />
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
            className="inline-flex items-center gap-1.5 rounded-control surface-accent px-3 py-1.5 text-sm font-medium interactive focus-ring"
          >
            <CheckIcon />
            {t("widgets.common.check")}
          </button>
          <button
            type="button"
            onClick={onReset}
            className="rounded-control border border-(--bd) px-3 py-1.5 text-sm font-medium text-(--mut) interactive focus-ring"
          >
            {t("widgets.debug.reset")}
          </button>
        </div>

        {/* Persistent outcome region — verdicts (and the reset note) are
            announced by TEXT SWAP inside an always-mounted role="status";
            mounting a fresh region per verdict is not reliably announced
            (the same fix bloch-target/cost-estimate/predict carry). */}
        <div role="status">
          {result && (
            <div
              className={`mt-3 rounded-control px-3.5 py-3 text-sm leading-relaxed ${VERDICT_STYLES[result.status]}`}
            >
              <EyebrowLabel strong className="mb-2 block">
                {t(VERDICT_LABEL[result.status])}
              </EyebrowLabel>
              {result.reason === "empty" ? t("reps.emptyProgram") : result.message}
              {recipeShown && (
                <NextStep
                  takeFocus={recipeFocus}
                  // On /review the recipe is a shown answer, like "Stuck? Show
                  // a correct answer": the solve after it is graded "again".
                  onShow={surface === "review" ? () => markPeeked(cardId) : undefined}
                >
                  {tiers.recipe}
                </NextStep>
              )}
            </div>
          )}
          {!result && resetNote && (
            <p className="mt-3 text-sm text-caption">
              {t("widgets.debug.resetDone")}
            </p>
          )}
        </div>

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
        {surface === "lesson" && result && result.status !== "error" && (
          <p className="mt-3">
            <PlaygroundLink source={code} qubits={gradedQubits(result)} />
          </p>
        )}

        <div role="status">
          {scheduled !== null && (
            <ScheduleNote days={scheduled} surface={surface} assisted={gradedAssisted} />
          )}
          {solvedGates !== null && (
            <BestGatesNote verb="Fixed" gates={solvedGates} best={bestGates} />
          )}
        </div>
      </div>
    </div>
  );
}
