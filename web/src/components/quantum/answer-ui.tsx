"use client";

/**
 * What every answered activity shares: the option forms, the schedule note,
 * the kept answer, "Try again", "Sure or guessing", the explanation panel, and
 * the button and field recipes.
 *
 * A LEAN module, like error-card: it imports no math kernel, no state readout
 * and no CopyButton, so the marked questions (marked-question.tsx) can use the
 * same forms the predictions use without dragging the kernel into their chunk.
 * Every symbol here is re-exported from `./widget-ui`, which stays the import
 * path for widgets that already need the heavy module.
 */

import type { ReactNode } from "react";
import { reviewDayPhrase } from "@/lib/review-schedule";
import { useLocale } from "@/i18n";
import { EyebrowLabel, REVEAL_PANEL } from "./error-card";

/**
 * Base recipe for a selectable answer option (predict / expectation /
 * cost-estimate). Deliberately carries NO padding — the three widgets size
 * their own options (`px-3` vs `px-2.5`), same reasoning as `fieldClass`.
 */
export const OPTION_BASE =
  "rounded-control border font-mono text-sm interactive focus-ring disabled:cursor-default";

/**
 * Answer-option tones. `neutral` is the unanswered resting state — tokenized
 * (--bd / --field / the muted tier) rather than the raw grays expectation-widget
 * had drifted onto, so a token retune reaches all three widgets.
 */
// The system has one ink, so each state is a different FORM, never a different
// colour: a selected option is filled; after the reveal the true answer wears
// a solid ink outline with a check before its label, and a wrong pick a dashed
// outline with a cross. The mark is in the label's own text, so it is read
// aloud with it.
export const OPTION_TONE: Record<"neutral" | "selected" | "correct" | "wrong", string> = {
  neutral:
    "border-(--bd) bg-(--field) text-caption hover:bg-(--surface-accent-subtle)",
  selected: "border-(--accent) bg-(--accent) text-(--text-on-accent)",
  correct:
    "border-(--border-accent) bg-(--field) font-medium text-(--text-primary) before:mr-1.5 before:content-['✓']",
  wrong:
    "border-dashed border-(--border-strong) bg-(--field) text-(--text-secondary) before:mr-1.5 before:content-['×']",
};

/**
 * The word that heads a verdict panel, so the outcome never rests on tone.
 * Each value is a dictionary key: render it through t().
 */
export const VERDICT_LABEL: Record<"solved" | "wrong" | "error", string> = {
  solved: "widgets.verdict.solved",
  wrong: "widgets.verdict.wrong",
  error: "widgets.verdict.error",
};

export const primaryActionClass =
  "rounded-xs surface-accent px-4 py-1.5 text-sm font-medium focus-ring interactive disabled:opacity-40";

// Tokenized on the same --bd/--field/--ink tier as fieldClass and Chip: the
// raw cool grays rendered a #6b7280-family control beside warm --mut captions
// inside the same card, and a token retune (like #172's) skipped them.
export const secondaryActionClass =
  "rounded-xs border border-(--bd) px-4 py-1.5 text-sm font-medium text-(--text-primary) hover:border-(--bd-2) hover:bg-(--surface-accent-subtle) focus-ring interactive";

// Deliberately carries NO sizing (padding/text-size): appending conflicting
// Tailwind utilities after a token is resolved by stylesheet order, not class
// order, so each control appends its own `px-* py-* text-*` instead.
export const fieldClass =
  "rounded-control border border-(--bd) bg-(--field) text-(--ink) focus-ring";

/**
 * The schedule note under a graded Rep's verdict ("Reviewed — next review in 6
 * days." on /review, "Added to your review — back in 6 days." in a lesson).
 * The 6-line nested ternary behind it was copy-pasted byte-identically across
 * all six graded Reps, and the wrapper had already drifted on the top margin
 * (mt-2 vs mt-1).
 *
 * `assisted` is set for a CORRECT attempt made after the learner opened
 * /review's "Stuck? Show a correct answer" in the card's current due window
 * (review-peek). It was graded "again" for that reason alone, so the note says
 * why the card returns so soon. A wrong attempt is "again" on its own merits
 * and gets the ordinary note.
 *
 * Deliberately carries NO `role="status"`: five of the six call sites already
 * sit inside an outcome live region, and a nested live region is not reliably
 * announced. Callers that need one own the wrapper.
 */
export function ScheduleNote({
  days,
  surface,
  assisted = false,
  guessed = false,
}: {
  days: number;
  surface?: "lesson" | "review";
  assisted?: boolean;
  /** A correct commit the learner marked as a guess: graded "guess", and the note says so. */
  guessed?: boolean;
}) {
  const { t } = useLocale();
  const phrase = reviewDayPhrase(days, t);
  return (
    <p className="mt-2 text-xs text-caption">
      {assisted
        ? t("reps.scheduleAssisted", { phrase })
        : guessed
          ? t("reps.scheduleGuessed", { phrase })
          : surface === "review"
          ? t("reps.scheduleReviewed", { phrase })
          : t("reps.scheduleAdded", { phrase })}
    </p>
  );
}

/**
 * A prediction's kept answer (kept-work), shown where this visit's verdict
 * would be: the learner's last pick and how it went.
 */
export function KeptAnswer({ answer, correct }: { answer: string; correct: boolean }) {
  const { t } = useLocale();
  return (
    <p data-kept-answer={correct ? "right" : "wrong"} className="mt-3 text-sm font-medium text-(--text-primary)">
      {correct ? t("keep.yourAnswerRight", { answer }) : t("keep.yourAnswerWrong", { answer })}
    </p>
  );
}

/** Starts a prediction over. Lesson only: a review is one graded commit. */
export function TryAgainButton({ onClick }: { onClick: () => void }) {
  const { t } = useLocale();
  return (
    <button type="button" onClick={onClick} className={`mt-3 ${secondaryActionClass}`}>
      {t("keep.tryAgain")}
    </button>
  );
}

/**
 * Why a widget the learner answered before is blank: its card is due. The
 * kept work is one press away, and the note says what the press costs: the
 * caller marks the card as peeked, so the review is graded as assisted.
 */
export function KeptDueNote({ solved = false, onShow }: { solved?: boolean; onShow: () => void }) {
  const { t } = useLocale();
  return (
    <div data-kept-due className="mt-3">
      <p className="text-xs text-caption">{solved ? t("keep.solvedDue") : t("keep.dueBlank")}</p>
      <button type="button" onClick={onShow} className={`mt-2 ${secondaryActionClass}`}>
        {solved ? t("keep.showVersion") : t("keep.showAnswer")}
      </button>
    </div>
  );
}

/**
 * "Sure" or "Guessing", asked before a prediction with few enough options that
 * a blind pick is often right (challenge-review's asksConfidence). A correct
 * guess is scheduled as "guess" rather than "good" (Grade in review-schedule).
 *
 * Two aria-pressed buttons under a legend, the same shape the answer options
 * use, and the same form for the chosen one: filled. It starts on "Sure", so
 * a learner who ignores it is graded as before.
 */
export function ConfidenceToggle({
  guessing,
  onChange,
  disabled,
}: {
  guessing: boolean;
  onChange: (guessing: boolean) => void;
  disabled: boolean;
}) {
  const { t } = useLocale();
  const option = (value: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={guessing === value}
      onClick={() => !disabled && onChange(value)}
      disabled={disabled}
      // Its own base, not OPTION_BASE: that one is mono, for basis states,
      // and two same-layer font utilities resolve by stylesheet order.
      className={`rounded-control border px-2.5 py-1 text-xs pointer-coarse:min-h-11 pointer-coarse:px-4 interactive focus-ring disabled:cursor-default ${
        guessing === value ? OPTION_TONE.selected : OPTION_TONE.neutral
      }`}
    >
      {label}
    </button>
  );
  return (
    <fieldset className="m-0 mt-4 border-0 p-0" disabled={disabled}>
      <legend className="mb-1.5 text-[11px] text-caption">{t("reps.confidenceLegend")}</legend>
      <div className="flex flex-wrap gap-2">
        {option(false, t("reps.confidenceSure"))}
        {option(true, t("reps.confidenceGuessing"))}
      </div>
    </fieldset>
  );
}

/**
 * The explanation under a committed prediction. It shows after every commit:
 * a learner who was right, perhaps by luck, used to get the verdict and no
 * reason. The heading and the rule carry the outcome (solid for right, dashed
 * for wrong), as every verdict panel does.
 */
export function PredictionExplanation({ correct, children }: { correct: boolean; children: ReactNode }) {
  const { t } = useLocale();
  return (
    <div
      data-explanation={correct ? "right" : "wrong"}
      className={`mt-3 rounded-control px-3.5 py-3 ${correct ? REVEAL_PANEL.accent : REVEAL_PANEL.warm}`}
    >
      <EyebrowLabel strong className="mb-1.5 block">
        {correct ? t("reps.explainRight") : t("reps.explainWrong")}
      </EyebrowLabel>
      <p className="text-sm leading-relaxed text-(--text-body)">{children}</p>
    </div>
  );
}
