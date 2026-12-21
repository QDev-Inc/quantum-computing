"use client";

import { useEffect, useMemo, useRef, useState, useId } from "react";
import { parseExpectation } from "@/lib/expectation-schema";
import {
  expectationTruth,
  gradeExpectation,
  expectationReviewAnswer,
  observableLabel,
  pauliString,
  fmtExpectation,
} from "@/lib/expectation-grade";
import { asksConfidence, cardIdFor, ratingForPrediction } from "@/lib/challenge-review";
import { gradeCardIfDue, getCardState, setCardContent } from "@/lib/review-store";
import { useCardLocation } from "@/lib/chapter-location";
import { wasPeeked } from "@/lib/review-peek";
import { nextIntervalDays } from "@/lib/review-schedule";
import { usePersistentSolved } from "./use-persistent-solved";
import { fitHash } from "@/lib/kept-work";
import { useKeptPick } from "./use-kept-work";
import {
  CheckIcon,
  Chip,
  ConfidenceToggle,
  PredictionExplanation,
  ErrorCard,
  KeptAnswer,
  KeptDueNote,
  TryAgainButton,
  EyebrowLabel,
  OPTION_BASE,
  OPTION_TONE,
  primaryActionClass,
  REVEAL_PANEL,
  ScheduleNote,
  VerdictBadge,
  WidgetCard,
} from "./widget-ui";
import { rich, useLocale } from "@/i18n";

/**
 * An expectation-value Rep rendered from a ```qexpect fenced block. The
 * learner reads a concrete circuit and a Pauli-string observable, works out
 * ⟨ψ|P|ψ⟩ in their head, and commits to one of four values BEFORE the reveal.
 * The three distractors are the canonical misconceptions (sign flip / ⟨P⟩
 * confused with P(+1) / expecting a definite ±1 reading), so a miss diagnoses
 * exactly which mental model slipped. One irreversible commit, like predict —
 * grading feeds FSRS through expectCardId + ratingForPrediction.
 *
 * The reveal tells the single-shot story: one measurement of P returns an
 * EIGENVALUE (+1 or −1) with P(+1) = (1 + ⟨P⟩)/2 — the expectation is the
 * long-run average of ±1 readings, the primitive every VQE energy term and
 * QML cost function is built from.
 *
 * Data shape (JSON inside the fence):
 *   { "id": "...", "prompt": "...", "program": "H 0", "observable": "Z 0",
 *     "qubits"?: 1, "hint"?: "..." }
 */

// Sizing only — the recipe and the tones come from widget-ui.
const OPTION_SIZE = "px-3 py-1.5 tabular-nums";

export function ExpectationWidget({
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
  const parsed = useMemo(() => parseExpectation(source), [source]);
  const spec = parsed.spec;
  // On /review, salt the option ORDER with the card's repetition count so a
  // scheduled re-review shuffles fresh — position memory must not grade as
  // mastery. Lesson mounts stay unsalted (stable layout, like cost-estimate).
  const truthResult = useMemo<ReturnType<typeof expectationTruth>>(() => {
    if (!spec) return { error: "no spec" };
    const salt =
      surface === "review" ? getCardState(`expect:${spec.id}`)?.reps ?? 0 : undefined;
    return expectationTruth(spec, salt);
  }, [spec, surface]);
  const truth = truthResult.truth;

  const cardId = cardIdFor("expect", spec?.id ?? "invalid");
  // The uniform solved-once-ever flag (qc:expect:<id>). Only a correct commit
  // marks it; the header chip stays a verdict of THIS commit (a pre-commit
  // "Correct" would misdescribe the fresh attempt), so the read is unused.
  const [, markSolved] = usePersistentSolved("expect", spec?.id ?? "invalid");
  const [selected, setSelected] = useState<number | null>(null);
  const [committed, setCommitted] = useState(false);
  const [correct, setCorrect] = useState(false);
  const [scheduled, setScheduled] = useState<number | null>(null);
  // Whether that grade was made after the answer was shown (see review-peek).
  const [gradedAssisted, setGradedAssisted] = useState(false);
  // "Sure" or "Guessing", asked only where a blind pick is often right.
  const [guessing, setGuessing] = useState(false);
  const [gradedGuess, setGradedGuess] = useState(false);
  // One persistent live region announces the verdict: swapping text in a
  // mounted region is reliably announced, mounting a new region is not. Focus
  // moves here when the commit unmounts the focused Lock button.
  const outcomeRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLFieldSetElement>(null);

  // The last pick made here, kept in this browser. Lesson only: on /review
  // the options are reshuffled and the attempt is always blank.
  const kept = useKeptPick({
    kind: "expect",
    id: spec?.id ?? "",
    fit: fitHash(spec?.program, spec?.observable, spec?.qubits),
    optionCount: truth?.options.length ?? 0,
    cardId,
    enabled: surface === "lesson" && !!spec,
  });
  // "Try again" leaves the page as it is pressed: focus goes to the options.
  useEffect(() => {
    if (kept.retries > 0) optionsRef.current?.querySelector("button")?.focus();
  }, [kept.retries]);

  useEffect(() => {
    if (committed) outcomeRef.current?.focus();
  }, [committed]);

  // The chapter this card sits in, recorded with its content (never on /review).
  const locate = useCardLocation(surface);

  // Cache content — including the raw fence source — so /review can re-mount
  // this Rep as a LIVE re-attempt (fresh mount = fresh commit).
  useEffect(() => {
    if (spec && truth) {
      setCardContent(cardId, {
        prompt: spec.prompt,
        answer: expectationReviewAnswer(spec, truth, t),
        kind: "expect",
        source,
        ...locate(),
      });
    }
  }, [spec, truth, cardId, source, locate, t]);

  if (!spec) return <ErrorCard label="expectation" message={parsed.error} />;
  if (!truth) return <ErrorCard label="expectation" message={truthResult.error} />;

  const programSteps = spec.program
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const label = observableLabel(truth.factors);
  const bareLabel = pauliString(truth.factors); // a shot measures the OPERATOR, not ⟨…⟩
  const confidence = asksConfidence(truth.options.length);

  // What is on screen: this visit's commit, or the kept answer from an
  // earlier one. A kept answer is shown as it was; nothing is graded again.
  const restored = committed ? null : kept.restored;
  const locked = committed || restored !== null;
  const pick = restored ? restored.pick[0] : selected;
  const verdict = restored ? restored.correct : correct;

  const commit = () => {
    if (locked || selected === null) return;
    const isCorrect = gradeExpectation(selected, truth);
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
    kept.keep([selected], isCorrect);
  };

  const tryAgain = () => {
    kept.retry();
    setSelected(null);
    setCommitted(false);
    setCorrect(false);
    setScheduled(null);
    setGradedAssisted(false);
    setGuessing(false);
    setGradedGuess(false);
  };

  const optionTone = (i: number): string => {
    if (!locked) return selected === i ? OPTION_TONE.selected : OPTION_TONE.neutral;
    if (i === truth.correctIndex) return OPTION_TONE.correct;
    if (pick === i) return OPTION_TONE.wrong;
    return OPTION_TONE.neutral;
  };

  return (
    <WidgetCard
      eyebrow={t("widgets.expect.eyebrow")}
      eyebrowAs="h3"
      eyebrowId={`${groupId}-title`}
      labelledBy={`${groupId}-title ${groupId}-prompt`}
      headerRight={
        locked ? (
          <VerdictBadge tone={verdict ? "accent" : "warm"}>
            {t(verdict ? "widgets.verdict.correct" : "widgets.verdict.wrong")}
          </VerdictBadge>
        ) : undefined
      }
    >
      <div className="px-4 py-4 sm:px-5">
        <p id={`${groupId}-prompt`} className="text-[0.95rem] leading-relaxed text-(--ink)">{spec.prompt}</p>

        <div className="mt-3 rounded-control border border-(--bd) bg-(--field) px-3 py-2.5">
          <pre className="m-0 whitespace-pre-wrap font-mono text-sm text-(--ink)">
            {programSteps.join("\n")}
          </pre>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Chip>{t("widgets.expect.observable", { label })}</Chip>
          <Chip>
            {t("widgets.common.qubits", undefined, truth.n)}
          </Chip>
        </div>

        {/* Toggle buttons, not fake radios — same rationale as cost-estimate:
            aria-pressed keeps native button keyboard behavior and the fieldset
            legend names the group. */}
        <fieldset ref={optionsRef} className="mt-4 m-0 border-0 p-0" disabled={locked}>
          <legend className="mb-1.5 text-[11px] text-caption">{t("widgets.expect.question", { label })}</legend>
          <div className="flex flex-wrap gap-2">
            {truth.options.map((v, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={pick === i}
                onClick={() => !locked && setSelected(i)}
                disabled={locked}
                className={`${OPTION_BASE} ${OPTION_SIZE} ${optionTone(i)}`}
              >
                {fmtExpectation(v)}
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
            disabled={selected === null}
            className={`mt-4 inline-flex items-center gap-1.5 ${primaryActionClass}`}
          >
            <CheckIcon />
            {t("widgets.common.lockPrediction")}
          </button>
        ) : (
          <>
            <div
              role="region"
              aria-label={t("widgets.expect.region")}
              className={`mt-4 rounded-control ${REVEAL_PANEL.accent} px-3.5 py-3`}
            >
              <EyebrowLabel strong className="mb-2 block">
                {t("widgets.expect.story")}
              </EyebrowLabel>
              <p className="text-sm leading-relaxed text-(--mut)">
                {rich(t("widgets.expect.storyBody", { observable: bareLabel, label }), {
                  value: <span className="font-mono tabular-nums">{fmtExpectation(truth.value)}</span>,
                  pPlus: <span className="font-mono tabular-nums">{fmtExpectation(truth.pPlus)}</span>,
                })}
              </p>
            </div>

            {/* After every commit, right or wrong: a correct pick deserves
                its reason as much as a miss does. */}
            {spec.hint && <PredictionExplanation correct={verdict}>{spec.hint}</PredictionExplanation>}
          </>
        )}

        {/* Persistent outcome region: the verdict is announced by a text swap
            in an always-mounted role=status node, and focus lands here when
            the commit unmounts the Lock button (matching cost-estimate). */}
        <div ref={outcomeRef} role="status" tabIndex={-1} className="focus:outline-none">
          {committed && (
            <p
              className={`mt-3 text-sm font-medium tabular-nums ${
                correct
                  ? "text-accent-dark"
                  : "text-warm-dark"
              }`}
            >
              {correct
                ? t("widgets.expect.correct", { label, value: fmtExpectation(truth.value) })
                : t("widgets.expect.wrong", { label, value: fmtExpectation(truth.value) })}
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
          {restored && <KeptAnswer answer={fmtExpectation(truth.options[restored.pick[0]])} correct={restored.correct} />}
        </div>
        {!locked && kept.due && !kept.answerSeen && <KeptDueNote onShow={kept.showKept} />}
        {locked && surface === "lesson" && <TryAgainButton onClick={tryAgain} />}
      </div>
    </WidgetCard>
  );
}
