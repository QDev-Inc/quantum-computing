"use client";

import { useEffect, useMemo, useRef, useState, useId } from "react";
import { parseCostEstimate } from "@/lib/cost-estimate-schema";
import {
  costEstimateTruth,
  gradeCostEstimate,
  costEstimateReviewAnswer,
  fmtUsd,
} from "@/lib/cost-estimate-grade";
import { cardIdFor, ratingForPrediction } from "@/lib/challenge-review";
import { gradeCardIfDue, getCardState, setCardContent } from "@/lib/review-store";
import { useCardLocation } from "@/lib/chapter-location";
import { wasPeeked } from "@/lib/review-peek";
import { nextIntervalDays } from "@/lib/review-schedule";
import { PRICING, costLabel } from "./cost";
import { usePersistentSolved } from "./use-persistent-solved";
import { fitHash } from "@/lib/kept-work";
import { useKeptPick } from "./use-kept-work";
import {
  CheckIcon,
  Chip,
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
import { formatFixed } from "./format";
import { useLocale } from "@/i18n";

/**
 * A cost-estimate Rep rendered from a ```qcostestimate fenced block. The
 * learner prices a described hardware run in their head and commits to one of
 * four dollar figures BEFORE the itemized breakdown is revealed. The three
 * distractors are the canonical pricing-model misconceptions (forgot the task
 * fee / forgot the shots / charged the task fee per shot), so a miss diagnoses
 * exactly what was dropped. Grading feeds FSRS through the shared adapter
 * (costCardId + ratingForPrediction) — one irreversible commit, like predict.
 *
 * The reveal also states what those shots BUY: the standard error of an
 * estimated probability at p = 0.5 is 1/(2√N) — shots purchase statistical
 * precision, never hardware fidelity.
 *
 * Data shape (JSON inside the fence):
 *   { "id": "...", "prompt": "...", "provider": "IonQ", "shots": 2000,
 *     "tasks"?: 1, "hint"?: "..." }
 */

// Sizing only — the recipe and the tones come from widget-ui.
const OPTION_SIZE = "px-3 py-1.5 tabular-nums";

// Two significant figures below 1%, one decimal above — a fixed one-decimal
// display would round 1,000,000 shots' 0.05% up to "0.1%", overstating the
// error 2x in the note whose whole point is honesty.
const fmtSePercent = (v: number): string =>
  v >= 1 ? formatFixed(v, 1) : String(parseFloat(v.toPrecision(2)));

export function CostEstimateWidget({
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
  const parsed = useMemo(() => parseCostEstimate(source), [source]);
  const spec = parsed.spec;
  // On /review, salt the option ORDER with the card's repetition count so a
  // scheduled re-review shuffles fresh — position memory must not grade as
  // mastery. Lesson mounts stay unsalted (stable layout), like expectation.
  const truthResult = useMemo<ReturnType<typeof costEstimateTruth>>(() => {
    if (!spec) return { error: "no spec" };
    const salt = surface === "review" ? getCardState(cardIdFor("cost", spec.id))?.reps ?? 0 : undefined;
    return costEstimateTruth(spec, salt);
  }, [spec, surface]);
  const truth = truthResult.truth;

  const cardId = cardIdFor("cost", spec?.id ?? "invalid");
  // The uniform solved-once-ever flag (qc:cost:<id>). Only a correct commit
  // marks it; the header chip stays a verdict of THIS commit (a pre-commit
  // "Correct" would misdescribe the fresh attempt), so the read is unused.
  const [, markSolved] = usePersistentSolved("cost", spec?.id ?? "invalid");
  const [selected, setSelected] = useState<number | null>(null);
  const [committed, setCommitted] = useState(false);
  const [correct, setCorrect] = useState(false);
  const [scheduled, setScheduled] = useState<number | null>(null);
  // Whether that grade was made after the answer was shown (see review-peek).
  const [gradedAssisted, setGradedAssisted] = useState(false);
  // One persistent live region announces the verdict: swapping text in a
  // mounted region is reliably announced, mounting a new region is not. Focus
  // moves here when the commit unmounts the focused Lock button.
  const outcomeRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLFieldSetElement>(null);

  // The last pick made here, kept in this browser. Lesson only: on /review
  // the options are reshuffled and the attempt is always blank.
  const kept = useKeptPick({
    kind: "cost",
    id: spec?.id ?? "",
    fit: fitHash(spec?.provider, spec?.shots, spec?.tasks),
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
  // this Rep as a LIVE re-attempt (fresh mount = fresh estimate).
  useEffect(() => {
    if (spec && truth) {
      setCardContent(cardId, {
        prompt: spec.prompt,
        answer: costEstimateReviewAnswer(spec, truth, t),
        kind: "cost",
        source,
        ...locate(),
      });
    }
  }, [spec, truth, cardId, source, locate, t]);

  if (!spec) return <ErrorCard label="cost-estimate" message={parsed.error} />;
  if (!truth) return <ErrorCard label="cost-estimate" message={truthResult.error} />;

  const rates = PRICING[spec.provider];
  const perTask = "perShot" in rates ? rates.perTask : 0;
  const perShot = "perShot" in rates ? rates.perShot : 0;
  // Hints may reference the live rates via placeholders so authored prose can
  // never drift from the pricing table the grading actually uses.
  const hintText = spec.hint
    ?.replaceAll("{perTask}", fmtUsd(perTask))
    .replaceAll("{perShot}", `$${perShot}`)
    .replaceAll("{shots}", spec.shots.toLocaleString("en-US"));

  // What is on screen: this visit's commit, or the kept answer from an
  // earlier one. A kept answer is shown as it was; nothing is graded again.
  const restored = committed ? null : kept.restored;
  const locked = committed || restored !== null;
  const pick = restored ? restored.pick[0] : selected;
  const verdict = restored ? restored.correct : correct;

  const commit = () => {
    if (locked || selected === null) return;
    const isCorrect = gradeCostEstimate(selected, truth);
    setCorrect(isCorrect);
    setCommitted(true);
    // Read before grading: grading moves the due window the mark belongs to.
    // So is trying again: the answer was on screen a moment ago.
    const assisted = wasPeeked(cardId) || kept.answerSeen;
    const graded = gradeCardIfDue(cardId, ratingForPrediction(isCorrect, assisted));
    if (graded) {
      setScheduled(nextIntervalDays(graded));
      // A miss is "again" on its own merits; only blame the peek for a hit.
      setGradedAssisted(assisted && isCorrect);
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
  };

  const optionTone = (i: number): string => {
    if (!locked) return selected === i ? OPTION_TONE.selected : OPTION_TONE.neutral;
    if (i === truth.correctIndex) return OPTION_TONE.correct;
    if (pick === i) return OPTION_TONE.wrong;
    return OPTION_TONE.neutral;
  };

  return (
    <WidgetCard
      eyebrow={t("widgets.costEstimate.eyebrow")}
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

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Chip>{spec.provider}</Chip>
          <Chip>
            {t("widgets.costEstimate.run", { shots: spec.shots.toLocaleString("en-US") }, spec.tasks)}
          </Chip>
          <Chip>{costLabel(spec.provider, t)}</Chip>
        </div>

        {/* Toggle buttons, not fake radios: role=radio without the roving-
            tabindex arrow-key contract contradicts what a screen reader
            announces. aria-pressed keeps native button keyboard behavior and
            the fieldset legend names the group. */}
        <fieldset ref={optionsRef} className="mt-4 m-0 border-0 p-0" disabled={locked}>
          <legend className="mb-1.5 text-[11px] text-caption">{t("widgets.costEstimate.question")}</legend>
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
                {fmtUsd(v)}
              </button>
            ))}
          </div>
        </fieldset>

        {!locked ? (
          <button
            type="button"
            onClick={commit}
            disabled={selected === null}
            className={`mt-4 inline-flex items-center gap-1.5 ${primaryActionClass}`}
          >
            <CheckIcon />
            {t("widgets.costEstimate.lock")}
          </button>
        ) : (
          <>
            <div
              role="region"
              aria-label={t("widgets.costEstimate.region")}
              className={`mt-4 rounded-control ${REVEAL_PANEL.accent} px-3.5 py-3`}
            >
              <EyebrowLabel strong className="mb-2 block">
                {t("widgets.costEstimate.itemized")}
              </EyebrowLabel>
              <dl className="space-y-1 font-mono text-sm tabular-nums text-(--mut)">
                <div className="flex justify-between gap-4">
                  <dt className="text-caption">
                    {t("widgets.costEstimate.taskFees", { tasks: spec.tasks, fee: fmtUsd(perTask) })}
                  </dt>
                  <dd>{fmtUsd(truth.taskFee)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-caption">
                    {t("widgets.costEstimate.shots", {
                      tasks: spec.tasks,
                      shots: spec.shots.toLocaleString("en-US"),
                      perShot,
                    })}
                  </dt>
                  <dd>{fmtUsd(truth.shotFee)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-accent/20 pt-1 font-semibold">
                  <dt>{t("widgets.costEstimate.total")}</dt>
                  <dd>{fmtUsd(truth.correct)}</dd>
                </div>
              </dl>
              <p className="mt-2.5 text-xs leading-relaxed text-caption">
                {t("widgets.costEstimate.buys", {
                  shots: spec.shots.toLocaleString("en-US"),
                  se: fmtSePercent(truth.sePercentPerTask),
                })}
              </p>
            </div>

            {hintText && !verdict && (
              <p className="mt-3 text-sm leading-relaxed text-warm-dark">{hintText}</p>
            )}
          </>
        )}

        {/* Persistent outcome region: the verdict is announced by a text swap
            in an always-mounted role=status node, and focus lands here when
            the commit unmounts the Lock button (matching bloch-target). */}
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
                ? t("widgets.costEstimate.correct", { cost: fmtUsd(truth.correct) })
                : t("widgets.costEstimate.wrong", { cost: fmtUsd(truth.correct) })}
            </p>
          )}
          {committed && scheduled !== null && (
            <ScheduleNote days={scheduled} surface={surface} assisted={gradedAssisted} />
          )}
          {restored && <KeptAnswer answer={fmtUsd(truth.options[restored.pick[0]])} correct={restored.correct} />}
        </div>
        {!locked && kept.due && !kept.answerSeen && <KeptDueNote onShow={kept.showKept} />}
        {locked && surface === "lesson" && <TryAgainButton onClick={tryAgain} />}
      </div>
    </WidgetCard>
  );
}
