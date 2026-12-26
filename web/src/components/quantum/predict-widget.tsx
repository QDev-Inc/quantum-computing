"use client";

import { useEffect, useMemo, useRef, useState, useId } from "react";
import { parsePredict } from "@/lib/predict-schema";
import { predictionTruth, gradePrediction, predictReviewAnswer } from "@/lib/predict-grade";
import { asksConfidence, cardIdFor, ratingForPrediction } from "@/lib/challenge-review";
import { gradeCardIfDue, setCardContent } from "@/lib/review-store";
import { useCardLocation } from "@/lib/chapter-location";
import { wasPeeked } from "@/lib/review-peek";
import { nextIntervalDays } from "@/lib/review-schedule";
import { PlaygroundLink } from "./playground-link";
import { basisLabel } from "./math";
import { parseProgram } from "./qsim-dsl";
import { usePersistentSolved } from "./use-persistent-solved";
import { fitHash } from "@/lib/kept-work";
import { useKeptPick } from "./use-kept-work";
import {
  CheckIcon,
  ConfidenceToggle,
  PredictionExplanation,
  cardShell,
  ErrorCard,
  EyebrowLabel,
  GateChips,
  KeptAnswer,
  KeptDueNote,
  OPTION_BASE,
  OPTION_TONE,
  ProbBars,
  REVEAL_PANEL,
  ScheduleNote,
  StateReadout,
  TryAgainButton,
  VerdictBadge,
} from "./widget-ui";
import { useLocale } from "@/i18n";

/**
 * A predict-then-run Rep rendered from a ```qpredict fenced block. The learner
 * sees a concrete circuit, commits a prediction about its outcome BEFORE the
 * simulation is revealed, then the result is shown and the prediction graded —
 * feeding the FSRS scheduler through the shared adapter (predictCardId +
 * ratingForPrediction). A correct prediction schedules the card as "good"; a miss
 * is an "again" lapse. A commit locks the controls.
 *
 * In a lesson the last pick and its verdict are kept in this browser
 * (kept-work) and shown again on a later visit, with "Try again". On /review
 * nothing is kept or shown: a review is one blank, graded commit.
 *
 * Data shape (JSON inside the fence):
 *   { "id": "...", "prompt": "...", "program": "H 0\nCNOT 0 1",
 *     "mode": "top-outcome" | "nonzero-states", "hint"?: "..." }
 */

// Composed from the shared shell (which already carries .glass's resting
// shadow — the appended shadow utility this used to repeat was a no-op).
const CARD = `not-prose my-8 overflow-hidden ${cardShell}`;

// Sizing only — the recipe and the tones come from widget-ui.
const OPTION_SIZE = "px-2.5 py-1.5";

export function PredictWidget({
  source,
  surface = "lesson",
}: {
  source: string;
  /** "review" when mounted on /review — the schedule note drops the "Added to your review" phrasing. */
  surface?: "lesson" | "review";
}) {
  const { t } = useLocale();
  // Names the card as a group: its heading and its prompt.
  const groupId = useId();
  const parsed = useMemo(() => parsePredict(source), [source]);
  const spec = parsed.spec;

  const truthResult = useMemo(
    () => (spec ? predictionTruth(spec) : { error: "no spec" as string | undefined }),
    [spec],
  );
  const truth = truthResult.truth;
  const program = useMemo(() => (spec ? parseProgram(spec.program) : null), [spec]);

  const cardId = cardIdFor("predict", spec?.id ?? "invalid");
  // The uniform solved-once-ever flag (qc:predict:<id>). Only a correct commit
  // marks it; the header chip stays a verdict of THIS commit (a pre-commit
  // "Correct" would misdescribe the fresh attempt), so the read is unused.
  const [, markSolved] = usePersistentSolved("predict", spec?.id ?? "invalid");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [committed, setCommitted] = useState(false);
  const [correct, setCorrect] = useState(false);
  const [scheduled, setScheduled] = useState<number | null>(null);
  // Whether that grade was made after the answer was shown (see review-peek).
  const [gradedAssisted, setGradedAssisted] = useState(false);
  // "Sure" or "Guessing", asked only where a blind pick is often right.
  const [guessing, setGuessing] = useState(false);
  const [gradedGuess, setGradedGuess] = useState(false);
  // Persistent live region + focus target for the commit outcome — mounting a
  // new role=status with its text announces inconsistently, and the commit
  // unmounts the focused Lock button (same pattern as bloch-target).
  const outcomeRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    if (committed) outcomeRef.current?.focus();
  }, [committed]);

  // The last pick made here, kept in this browser. Lesson only.
  const kept = useKeptPick({
    kind: "predict",
    id: spec?.id ?? "",
    fit: fitHash(spec?.program, spec?.mode),
    optionCount: truth ? 1 << truth.n : 0,
    cardId,
    enabled: surface === "lesson" && !!spec,
  });
  // "Try again" leaves the page as it is pressed: focus goes to the options.
  useEffect(() => {
    if (kept.retries > 0) optionsRef.current?.querySelector("button")?.focus();
  }, [kept.retries]);

  // The chapter this card sits in, recorded with its content (never on /review).
  const locate = useCardLocation(surface);

  // Cache content — including the raw fence source — so /review can re-mount
  // this Rep as a LIVE re-attempt (fresh mount = fresh prediction).
  useEffect(() => {
    if (spec && truth) {
      setCardContent(cardId, {
        prompt: spec.prompt,
        answer: predictReviewAnswer(truth, spec.mode, t),
        kind: "predict",
        source,
        ...locate(),
      });
    }
  }, [spec, truth, cardId, source, locate, t]);

  if (!spec) {
    return (
      <ErrorCard
        label="predict"
        message={parsed.error ?? "invalid predict block"}
        className="my-8"
      />
    );
  }
  if (!program || program.error || !truth) {
    return (
      <ErrorCard
        label="predict"
        message={truthResult.error ?? program?.error ?? "invalid circuit"}
        className="my-8"
      />
    );
  }

  const n = truth.n;
  const single = spec.mode === "top-outcome";
  const options = Array.from({ length: 1 << n }, (_, i) => i);
  const truthSet = new Set(single ? truth.topIndices : truth.nonzeroIndices);
  // One or two qubits: two or four basis states to pick from.
  const confidence = asksConfidence(options.length);

  // What is on screen: this visit's commit, or the kept answer from an
  // earlier one. A kept answer is shown as it was; nothing is graded again.
  const restored = committed ? null : kept.restored;
  const locked = committed || restored !== null;
  const picks = restored ? new Set(restored.pick) : selected;
  const verdict = restored ? restored.correct : correct;

  const toggle = (i: number) => {
    if (locked) return;
    setSelected((prev) => {
      if (single) return new Set([i]);
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const commit = () => {
    if (locked || selected.size === 0) return;
    const pick: number | number[] = single ? [...selected][0] : [...selected];
    const isCorrect = gradePrediction(pick, truth, spec.mode);
    setCorrect(isCorrect);
    setCommitted(true);
    // Read before grading: grading moves the due window the mark belongs to.
    // So is trying again: the answer was on screen a moment ago.
    const assisted = wasPeeked(cardId) || kept.answerSeen;
    const guessed = confidence && guessing;
    const graded = gradeCardIfDue(cardId, ratingForPrediction(isCorrect, assisted, guessed));
    if (graded) {
      setScheduled(nextIntervalDays(graded));
      // A miss is "again" on its own merits; only blame the peek for a hit.
      setGradedAssisted(assisted && isCorrect);
      // Likewise the guess: it only changed the grade of a correct commit.
      setGradedGuess(guessed && isCorrect && !assisted);
    }
    if (isCorrect) markSolved();
    kept.keep([...selected], isCorrect);
  };

  const tryAgain = () => {
    kept.retry();
    setSelected(new Set());
    setCommitted(false);
    setCorrect(false);
    setScheduled(null);
    setGradedAssisted(false);
    setGuessing(false);
    setGradedGuess(false);
  };

  const optionTone = (i: number): string => {
    if (!locked) return selected.has(i) ? OPTION_TONE.selected : OPTION_TONE.neutral;
    if (truthSet.has(i)) return OPTION_TONE.correct; // reveal the truth
    if (picks.has(i)) return OPTION_TONE.wrong; // a wrong pick the learner made
    return OPTION_TONE.neutral;
  };

  return (
    <div className={CARD} role="group" aria-labelledby={`${groupId}-title ${groupId}-prompt`}>
      <div className="flex items-center justify-between gap-3 border-b border-(--bd) px-4 py-3 sm:px-5">
        <EyebrowLabel strong as="h3" id={`${groupId}-title`}>
          {t("widgets.predict.eyebrow")}
        </EyebrowLabel>
        {locked && (
          <VerdictBadge tone={verdict ? "accent" : "warm"}>
            {t(verdict ? "widgets.verdict.correct" : "widgets.verdict.wrong")}
          </VerdictBadge>
        )}
      </div>

      <div className="px-4 py-4 sm:px-5">
        <p id={`${groupId}-prompt`} className="text-[0.95rem] leading-relaxed text-(--ink)">{spec.prompt}</p>

        <div className="mt-3 flex flex-wrap gap-1">
          <GateChips gates={program.gates} />
        </div>

        <fieldset ref={optionsRef} className="mt-4 border-0 p-0 m-0" disabled={locked}>
          <legend className="text-[11px] text-caption mb-1.5">
            {t(single ? "widgets.predict.single" : "widgets.predict.multi")}
          </legend>
          {/* Single mode uses aria-pressed toggle buttons, not fake radios:
              role=radio without the roving-tabindex arrow-key contract
              contradicts what a screen reader announces. Multi mode keeps
              checkbox semantics — independent tab stops are correct there. */}
          <div className="flex flex-wrap gap-2" role={single ? undefined : "group"}>
            {options.map((i) => (
              <button
                key={i}
                type="button"
                role={single ? undefined : "checkbox"}
                aria-checked={single ? undefined : picks.has(i)}
                aria-pressed={single ? picks.has(i) : undefined}
                onClick={() => toggle(i)}
                disabled={locked}
                className={`${OPTION_BASE} ${OPTION_SIZE} ${optionTone(i)}`}
              >
                |{basisLabel(i, n)}⟩
              </button>
            ))}
          </div>
        </fieldset>

        {/* Not part of a kept answer: how sure they were is not recorded. */}
        {confidence && !restored && (
          <ConfidenceToggle guessing={guessing} onChange={setGuessing} disabled={locked} />
        )}

        {!locked ? (
          <button
            type="button"
            onClick={commit}
            disabled={selected.size === 0}
            className="mt-4 inline-flex items-center gap-1.5 rounded-control surface-accent px-3 py-1.5 text-sm font-medium interactive focus-ring disabled:opacity-60"
          >
            <CheckIcon />
            {t("widgets.common.lockPrediction")}
          </button>
        ) : (
          <>
            <div
              role="region"
              aria-label={t("widgets.predict.simulated")}
              className={`mt-4 rounded-control ${REVEAL_PANEL.accent} px-3.5 py-3`}
            >
              <EyebrowLabel strong className="mb-2 block">
                {t("widgets.predict.simulated")}
              </EyebrowLabel>
              <ProbBars probs={truth.probs} n={n} />
              <StateReadout state={truth.state} n={n} />
            </div>

            {/* After every commit, right or wrong: a correct pick deserves
                its reason as much as a miss does. */}
            {spec.hint && <PredictionExplanation correct={verdict}>{spec.hint}</PredictionExplanation>}
          </>
        )}

        {/* Persistent outcome region — verdict announced by text swap, focus
            lands here when the commit unmounts the Lock button. */}
        <div ref={outcomeRef} role="status" tabIndex={-1} className="focus:outline-none">
          {committed && (
            <p
              className={`mt-3 text-sm font-medium ${
                correct
                  ? "text-accent-dark"
                  : "text-warm-dark"
              }`}
            >
              {correct
                ? t("widgets.predict.correct")
                : t("widgets.predict.wrong")}
            </p>
          )}
          {committed && scheduled !== null && (
            <ScheduleNote
              days={scheduled}
              surface={surface}
              assisted={gradedAssisted}
              guessed={gradedGuess}
            />
          )}
          {restored && (
            <KeptAnswer
              answer={restored.pick.map((i) => `|${basisLabel(i, n)}⟩`).join(", ")}
              correct={restored.correct}
            />
          )}
        </div>
        {!locked && kept.due && !kept.answerSeen && <KeptDueNote onShow={kept.showKept} />}
        {locked && surface === "lesson" && (
          <>
            <p className="mt-3">
              <PlaygroundLink source={spec.program} />
            </p>
            <TryAgainButton onClick={tryAgain} />
          </>
        )}
      </div>
    </div>
  );
}
