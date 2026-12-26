"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { basisLabel, cAbs2, type Complex } from "./math";
import type { ParsedGate } from "./qsim-dsl";
import { closerLook, diracString, statesReadAlike, toPythonState } from "./state-readout";
import { formatFixed, formatPercent } from "./format";
import {
  cardShell,
  ErrorCard,
  EyebrowLabel,
  REVEAL_PANEL,
  CheckIcon,
  VerdictBadge,
} from "./error-card";
import { CopyButton } from "../copy-button";
import { reviewDayPhrase } from "@/lib/review-schedule";
import { useLocale } from "@/i18n";

/**
 * Shared presentational primitives for the circuit-family explorables
 * (CircuitLab, WavefunctionScrubber, CorrelationDemo, BlochBuilder). These were
 * previously copy-pasted verbatim across the widgets; centralizing them keeps
 * the gate-label rules, pill styling, probability-bar geometry, and Dirac/copy
 * readout in one place.
 *
 * Token convention: `.text-caption` is the canonical spelling for the muted
 * tier (globals.css calls it "the single source for the muted tier"). The bare
 * `text-(--mut)` arbitrary value renders identically, but new code should use
 * `.text-caption` so a widget author copying a neighbouring file lands on one
 * spelling.
 */

/** Human-readable label for a parsed gate. */
export function gateLabel(g: ParsedGate): string {
  return g.gate === "CNOT"
    ? `CNOT ${g.control}→${g.target}`
    : g.bound
      ? `${g.gate}(θ) q${g.target}`
      : g.theta !== undefined
        ? // formatFixed (not raw toFixed) so a tiny negative literal angle
          // renders "0.00" rather than the signed-zero wart "-0.00".
          `${g.gate}(${formatFixed(g.theta, 2)}) q${g.target}`
        : `${g.gate} q${g.target}`;
}

/**
 * The transport glyph shared by every play/pause affordance (the wavefunction
 * scrubber, the playground's state panel, the runnable editor's Run button).
 * Same rationale as CheckIcon (now in ./error-card, re-exported below): it had
 * been redeclared byte-identically in
 * three modules, shipping the same markup in three separate dynamic chunks.
 * `playing` swaps in the pause bars; callers with no paused state (Run) omit it
 * and get the triangle.
 */
export function PlayIcon({ playing = false }: { playing?: boolean } = {}) {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {playing ? <path d="M8 5h3v14H8zM13 5h3v14h-3z" /> : <path d="M8 5v14l11-7z" />}
    </svg>
  );
}

/** One gate pill. `active` highlights it (e.g. the scrubber's current gate). */
export function GateChip({ label, active = false }: { label: ReactNode; active?: boolean }) {
  return (
    <span
      // "step" fits the scrubber's gate sequence; React drops the attribute
      // entirely when undefined, so non-scrubber consumers are unaffected.
      aria-current={active ? "step" : undefined}
      className={`rounded-chip px-2 py-0.5 text-[11px] font-mono transition-colors duration-150 ${
        active
          ? "chip-selected"
          : "border border-(--bd) bg-(--field) text-caption"
      }`}
    >
      {label}
    </span>
  );
}

/** The row of gate pills for a parsed program. `activeIndex` highlights one. */
export function GateChips({
  gates,
  activeIndex,
}: {
  gates: ParsedGate[];
  activeIndex?: number;
}) {
  return (
    <>
      {gates.map((g, i) => (
        <GateChip key={i} label={gateLabel(g)} active={i === activeIndex} />
      ))}
    </>
  );
}

export function Bar({
  label,
  fraction,
  valueText,
  fillClass = "bar-fill",
  labelClassName = "text-caption",
  valueClassName = "text-caption",
  valueWidth = "w-12",
  ket = true,
  marker,
  ariaLabel,
}: {
  label: string;
  fraction: number;
  valueText: ReactNode;
  fillClass?: string;
  labelClassName?: string;
  valueClassName?: string;
  /** Width class for the right-hand readout column (two-tone readouts use w-24). */
  valueWidth?: string;
  /**
   * Wrap the label in a Dirac ket (`|label⟩`). True for basis-state rows, which
   * is every original caller. Pass `false` for labels that are not kets — the
   * qham term list keys its rows on Pauli strings (`IIIZ`, `XXYY`), and that one
   * hardcoded wrapper was the sole reason the widget hand-rolled its own copy of
   * this row rather than reusing it.
   */
  ket?: boolean;
  /**
   * Expected-value marker: a thin vertical line inside the track at `fraction`.
   * Its presence switches the track to overflow-visible — at 100% the 2px line
   * pokes past the rounded edge and overflow-hidden would clip it.
   */
  marker?: { fraction: number; title?: string };
  /**
   * When set, the row is exposed as a single named `role="img"` node (children
   * become presentational). An aria-label on the bare div would be prohibited
   * naming (ARIA: role=generic) and never reliably reach AT.
   */
  ariaLabel?: string;
}) {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <div
      className="flex items-center gap-2"
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
    >
      <span className={`w-12 shrink-0 font-mono text-xs ${labelClassName}`}>
        {ket ? <>|{label}&#10217;</> : label}
      </span>
      <span
        className={`relative h-1.5 flex-1 bg-(--track) ${
          marker ? "overflow-visible" : "overflow-hidden"
        }`}
      >
        <span
          className={`absolute inset-y-0 left-0 overflow-hidden transition-[width] duration-200 motion-reduce:transition-none ${fillClass}`}
          style={{ width: `${pct.toFixed(2)}%` }}
        />
        {marker && (
          <span
            // Information-bearing graphic (the shots sampler's whole teaching
            // point), so it takes WCAG 1.4.11's 3:1 non-text floor: the light
            // theme pairs DOWN to --accent-dark exactly like the text tier,
            // because the raw light --accent is 2.79:1 on --surface-base.
            // Pinned by token-contrast.test.ts's graphics-tier assertions.
            className="absolute -top-1 -bottom-1 w-px bg-(--text-primary)"
            style={{ left: `${(Math.max(0, Math.min(1, marker.fraction)) * 100).toFixed(2)}%` }}
            title={marker.title}
          />
        )}
      </span>
      <span
        className={`${valueWidth} shrink-0 text-right font-mono text-xs tabular-nums ${valueClassName}`}
      >
        {valueText}
      </span>
    </div>
  );
}

/**
 * The de-emphasized bar fill for rows that are not the one being taught.
 * Single-sourced because grover (gray-300/600) and qft (gray-400/500) had
 * drifted onto two different grays for the identical role.
 */
export const NEUTRAL_BAR_FILL = "bg-(--track)";

/** The "this row carries the verdict" label treatment. */
export const EMPHASIS_LABEL = "text-accent-dark font-semibold";

/** Probability bars: one row per basis state (|label⟩, accent fill, percentage). */
export function ProbBars({
  probs,
  n,
  labelFor = basisLabel,
  highlightIndex,
}: {
  probs: number[];
  n: number;
  labelFor?: (idx: number, n: number) => string;
  /**
   * Marks the decisive row (e.g. Deutsch-Jozsa's all-zeros outcome, on which
   * the whole verdict rests). Its label/value get the accent emphasis so the
   * verdict chip has a visible referent; the fills stay uniform, since here
   * every row is real data rather than grover's marked-vs-unmarked split.
   */
  highlightIndex?: number;
}) {
  return (
    <div className="space-y-1.5">
      {probs.map((p, idx) => {
        const emphasized = idx === highlightIndex;
        return (
          <Bar
            key={idx}
            label={labelFor(idx, n)}
            fraction={p}
            valueText={formatPercent(p * 100)}
            labelClassName={emphasized ? EMPHASIS_LABEL : "text-caption"}
            valueClassName={emphasized ? EMPHASIS_LABEL : "text-caption"}
          />
        );
      })}
    </div>
  );
}

/** Dirac state line + copy-as-notation / copy-as-Python buttons. */
export function StateReadout({ state, n }: { state: Complex[]; n: number }) {
  const { t } = useLocale();
  return (
    <div className="mt-4 flex items-start gap-2">
      <p className="min-w-0 flex-1 break-words font-mono text-sm text-(--ink)">
        <span className="text-caption">|&#968;&#10217; = </span>
        <span className="text-accent-dark">{diracString(state, n)}</span>
      </p>
      <div className="flex shrink-0 items-center gap-1">
        <CopyButton getText={() => diracString(state, n)} label={t("widgets.common.copyState")} />
        <span className="flex items-center">
          <CopyButton getText={() => toPythonState(state)} label={t("widgets.common.copyPython")} />
          {/* decorative — the copy button already says "runnable Python" to AT */}
          <span aria-hidden="true" className="-ml-1 rounded bg-accent/10 px-1 py-0.5 font-mono text-[9px] text-accent-dark">py</span>
        </span>
      </div>
    </div>
  );
}

/**
 * What a missed qchallenge or qdebug shows under its verdict: the state the
 * learner's circuit made beside the state it was graded against. A miss used
 * to return words only, so "H 0 / CNOT 1 0" and "X 0 / CNOT 0 1" read the same
 * and the learner never saw what their own gates had done.
 *
 * The two panels differ by FORM, as every state here does: the learner's is
 * the dashed outline a wrong pick wears, the target's the solid one.
 *
 * Mount it OUTSIDE the outcome live region: StateReadout's copy buttons each
 * carry their own role="status", and a nested live region is not reliably
 * announced.
 */
export function StateCompare({
  learner,
  target,
  n,
}: {
  learner: Complex[];
  target: Complex[];
  n: number;
}) {
  const { t } = useLocale();
  const uid = useId();
  const panel = "min-w-0 rounded-control border px-3 py-3";
  // Grading is finer than the figures: a near-miss angle can be wrong and
  // still print two identical panels. Say so, and show where they part.
  const alike = statesReadAlike(learner, target, n);
  const closer = alike ? closerLook(learner, target, n) : null;
  return (
    <div
      role="group"
      aria-label={t("reps.compareLabel")}
      data-state-compare
      className="mt-3 grid gap-3 sm:grid-cols-2"
    >
      {/* Each panel is a named group, so its two copy buttons (which carry the
          same names in both panels) are heard as this state's. */}
      <div
        role="group"
        aria-labelledby={`${uid}-learner`}
        data-state="learner"
        className={`${panel} border-dashed border-(--border-strong)`}
      >
        <EyebrowLabel strong className="mb-2 block">
          <span id={`${uid}-learner`}>{t("reps.yourCircuit")}</span>
        </EyebrowLabel>
        <ProbBars probs={learner.map(cAbs2)} n={n} />
        <StateReadout state={learner} n={n} />
      </div>
      <div
        role="group"
        aria-labelledby={`${uid}-target`}
        data-state="target"
        className={`${panel} border-(--border-accent)`}
      >
        <EyebrowLabel strong className="mb-2 block">
          <span id={`${uid}-target`}>{t("reps.targetState")}</span>
        </EyebrowLabel>
        <ProbBars probs={target.map(cAbs2)} n={n} />
        <StateReadout state={target} n={n} />
      </div>
      {alike && (
        <p data-compare-close className="text-sm text-(--text-secondary) sm:col-span-2">
          <EyebrowLabel strong className="mb-1 block">
            {t("reps.compareCloseLabel")}
          </EyebrowLabel>
          {t("reps.compareClose")}
          {closer && (
            <>
              {" "}
              <span className="font-mono text-(--ink)">
                {t("reps.compareCloser", closer)}
              </span>
            </>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * The second hint tier, inside the verdict panel. The first tier (the nudge)
 * is the panel's own message; this is the recipe under it, headed by its
 * label so the two never read as one paragraph.
 */
export function NextStep({
  children,
  takeFocus = false,
  onShow,
}: {
  children: ReactNode;
  /**
   * true when the learner asked for it with "Show the next step". That button
   * leaves the page as this appears, and focus must not fall to <body> with
   * it, so focus moves here. A recipe shown by a second miss leaves focus on
   * Check, where it was. Read once, as this mounts.
   */
  takeFocus?: boolean;
  /** Called once as the recipe appears (on /review it counts as a shown answer). */
  onShow?: () => void;
}) {
  const { t } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef({ takeFocus, onShow });
  useEffect(() => {
    first.current.onShow?.();
    if (first.current.takeFocus) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      data-hint-recipe
      className="mt-3 border-t border-(--bd) pt-3 focus-ring"
    >
      <EyebrowLabel strong className="mb-1 block">
        {t("reps.nextStep")}
      </EyebrowLabel>
      {children}
    </div>
  );
}

/** Asks for the recipe before the second miss would show it. */
export function ShowNextStep({ onClick }: { onClick: () => void }) {
  const { t } = useLocale();
  return (
    <button type="button" onClick={onClick} className="mt-2 text-action text-sm focus-ring">
      {t("reps.showNextStep")}
    </button>
  );
}

// `cardShell`, `ErrorCard`, `EyebrowLabel`, `REVEAL_PANEL`, `CheckIcon` and
// `VerdictBadge` live in ./error-card so the widget fence — and any light
// consumer that needs only a shell, a label or a badge (quiz, review-card, the
// /review dashboard) — can use them without pulling this module (and its
// math/copy dependencies) into its chunk. Re-exported here so widgets that
// already need the heavy module keep importing everything from "./widget-ui".
export { cardShell, ErrorCard, EyebrowLabel, REVEAL_PANEL, CheckIcon, VerdictBadge };

/**
 * Chip tones. `neutral` is the resting descriptor. `warn` is the caution tier
 * for a caveat the learner must carry (e.g. "STO-3G minimal basis" — a model
 * limitation, not a feature), on the system's warm tokens rather than the raw
 * `amber-100/amber-700` recipe two widgets had each hand-rolled: the same words
 * were rendering neutral in qham and amber in qpes inside one lesson.
 */
export const CHIP_TONE: Record<"neutral" | "warn", string> = {
  neutral: "border-(--bd) bg-(--field) text-caption",
  // Caution is a dashed outline, a form the neutral chip does not have.
  warn: "border-dashed border-(--border-strong) bg-(--field) text-(--text-primary)",
};

export function Chip({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "warn";
}) {
  return (
    <span
      className={`rounded-chip border px-2.5 py-0.5 text-[11px] font-mono ${CHIP_TONE[tone]}`}
    >
      {children}
    </span>
  );
}

export function WidgetCard({
  eyebrow,
  eyebrowAs,
  eyebrowId,
  chips,
  headerRight,
  header,
  children,
  className = "my-6",
  labelledBy,
}: {
  eyebrow?: ReactNode;
  eyebrowAs?: "span" | "h3";
  eyebrowId?: string;
  /** Ids that name the card as a group (an activity: its heading and prompt). */
  labelledBy?: string;
  chips?: ReactNode;
  headerRight?: ReactNode;
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const hasHeader = header !== undefined || eyebrow !== undefined;
  // A card with an eyebrow is a group named by it, so an agent or a screen
  // reader can find "Circuit lab" or "Grover search" by role and name and
  // scope its controls to that card. An activity names itself by heading and
  // prompt instead (`labelledBy`).
  const autoId = useId();
  const nameId = eyebrowId ?? `${autoId}-eyebrow`;
  const groupLabel = labelledBy ?? (header === undefined && eyebrow !== undefined ? nameId : undefined);
  let headerNode: ReactNode = header;
  if (headerNode === undefined && eyebrow !== undefined) {
    headerNode = headerRight !== undefined ? (
      <div className="flex items-center justify-between gap-2 border-b border-(--bd) px-4 py-2">
        <EyebrowLabel as={eyebrowAs} id={nameId}>{eyebrow}</EyebrowLabel>
        {headerRight}
      </div>
    ) : (
      <div className="flex flex-wrap items-center gap-2 border-b border-(--bd) px-4 py-2">
        <EyebrowLabel as={eyebrowAs} id={nameId}>{eyebrow}</EyebrowLabel>
        {chips}
      </div>
    );
  }
  return (
    <div
      role={groupLabel ? "group" : undefined}
      aria-labelledby={groupLabel}
      className={`not-prose ${className} ${cardShell}${hasHeader ? " overflow-hidden" : ""}`}
    >
      {headerNode}
      {children}
    </div>
  );
}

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
      className={`rounded-control border px-2.5 py-1 text-xs interactive focus-ring disabled:cursor-default ${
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

/**
 * One line of syntax under every DSL circuit editor (qchallenge, qdebug). The
 * first "Your turn" used to open on an empty box with no hint of the notation,
 * so a newcomer's first Check was a guess at the grammar, not at the physics.
 * Static on purpose: it is the same reminder every time, and none of its
 * examples is a whole answer to a shipped challenge on its own.
 */
export function DslSyntaxNote({ id }: { id: string }) {
  const { t } = useLocale();
  return (
    <p id={id} className="mt-2 font-mono text-xs text-caption">
      {t("reps.dslSyntax")}
    </p>
  );
}

/**
 * The shortest-solution caption on the two DSL-editor Reps, identical but for
 * the leading verb (challenge "Solved", debug-circuit "Fixed"). Sits beside
 * ScheduleNote above and shares its `mt-2` offset so the pair reads as one block.
 *
 * Like ScheduleNote, carries no `role="status"` — both call sites already sit
 * inside an outcome live region.
 */
export function BestGatesNote({
  verb,
  gates,
  best,
}: {
  verb: "Solved" | "Fixed";
  gates: number;
  /** The personal best; only mentioned when this solve did not match it. */
  best: number | null;
}) {
  const { t } = useLocale();
  return (
    <p className="mt-2 text-xs text-caption tabular-nums">
      {t(verb === "Fixed" ? "widgets.best.fixed" : "widgets.best.solved", undefined, gates)}
      {best !== null && best < gates
        ? t("widgets.best.match", { best })
        : t("widgets.best.isBest")}
    </p>
  );
}

/**
 * The result panel below a Rep widget's controls. One source for the three
 * verdict states so sibling widgets a learner meets back to back cannot drift
 * — challenge and debug-circuit had already diverged on the `error` border
 * token (--bd at 0.13 alpha vs --bd-2 at 0.22), rendering different border
 * strengths for the same state. --bd (challenge's value) is canonical.
 */
export const VERDICT_STYLES: Record<"solved" | "wrong" | "error", string> = {
  solved: `${REVEAL_PANEL.accent} text-(--text-primary)`,
  wrong: `${REVEAL_PANEL.warm} text-(--text-body)`,
  error: "border-l-2 border-(--bd) bg-(--field) text-caption",
};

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

// LiveStatus is now single-sourced in ../live-status and shared with the auth
// surface (password-checklist.tsx). Re-exported here so the explorables keep
// importing it from "./widget-ui" unchanged.
export { LiveStatus } from "../live-status";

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
 * One labeled range-slider row, shared by every explorable that exposes a
 * numeric control (angle θ/φ, depth, iterations, bond length R, error rate, …).
 * Centralizes the invariant contract the per-widget copies kept drifting on:
 * the `slider flex-1 focus-ring` input (focus ring; the >=24px WCAG 2.5.8
 * touch target is owned by the `.slider` recipe in globals.css and pinned by
 * slider-target-size.test.ts), the
 * `aria-label`/`aria-valuetext` pairing, the `tabular-nums` value readout, and a
 * self-owned `useId` wiring `<label htmlFor>` to the input (callers no longer
 * thread their own id). `display` is the rendered value (e.g. `1.57 rad`, `42`,
 * a unit sub-span); `parse` converts the raw string (default `parseFloat`; pass
 * a base-10 `parseInt` for integer sliders). Bespoke geometry stays per-caller:
 * `valueWidth` (the readout column), `labelClassName` (symbol vs word, size),
 * and `rowClassName` (inline `mt-*` row vs full-bleed `border-t … px-4 py-3`
 * card section). `leading` injects a node before the input (e.g. a play button);
 * `labelAbove` stacks the label over the input for grid layouts.
 */
export function LabeledSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  ariaLabel,
  ariaValueText,
  display,
  parse = parseFloat,
  rowClassName = "flex items-center gap-3",
  labelClassName = "shrink-0 font-mono text-sm text-caption",
  valueWidth = "w-16",
  labelAbove = false,
  leading,
  exact,
}: {
  label?: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  ariaValueText?: string;
  display: ReactNode;
  parse?: (raw: string) => number;
  rowClassName?: string;
  labelClassName?: string;
  valueWidth?: string;
  labelAbove?: boolean;
  leading?: ReactNode;
  /**
   * Opt in to a number field beside the slider, bound to the same value, for
   * a reader who wants to type a value rather than drag: a screen-reader or
   * keyboard user, or an agent. `scale` converts the slider's value to the
   * field's unit (180/π shows radians as degrees). A typed value is snapped
   * to the slider's step and clamped to its range when it is committed.
   */
  exact?: { label: string; scale?: number };
}) {
  const id = useId();
  // A label-less slider (e.g. a timeline scrubber) relies on aria-label alone.
  const labelEl =
    label === undefined ? null : (
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
    );
  const inputEl = (
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parse(e.target.value))}
      className="slider flex-1 focus-ring"
      aria-label={ariaLabel}
      aria-valuetext={ariaValueText}
    />
  );
  const valueEl = (
    <span
      className={`${valueWidth} shrink-0 text-right font-mono text-xs tabular-nums text-caption`}
    >
      {display}
    </span>
  );
  const exactEl = exact ? (
    <ExactField value={value} min={min} max={max} step={step} onChange={onChange} {...exact} />
  ) : null;

  if (labelAbove) {
    return (
      <div className={rowClassName}>
        {labelEl}
        <div className="flex items-center gap-3">
          {leading}
          {inputEl}
          {valueEl}
          {exactEl}
        </div>
      </div>
    );
  }

  return (
    <div className={rowClassName}>
      {leading}
      {labelEl}
      {inputEl}
      {valueEl}
      {exactEl}
    </div>
  );
}

/** Snap a typed value to the slider's grid and range. */
export function snapToStep(raw: number, min: number, max: number, step: number): number {
  const snapped = min + Math.round((raw - min) / step) * step;
  return Math.min(max, Math.max(min, snapped));
}

function ExactField({
  value,
  min,
  max,
  step,
  onChange,
  label,
  scale = 1,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label: string;
  scale?: number;
}) {
  // A draft while the field is being typed in, so "4" on the way to "45" is
  // not snapped under the reader's cursor; committed on Enter or blur.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = String(Math.round(value * scale * 100) / 100);
  const commit = () => {
    if (draft === null) return;
    const typed = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(typed)) onChange(snapToStep(typed / scale, min, max, step));
    setDraft(null);
  };
  return (
    <input
      type="number"
      aria-label={label}
      value={draft ?? shown}
      min={Math.round(min * scale * 100) / 100}
      max={Math.round(max * scale * 100) / 100}
      step={Math.round(step * scale * 100) / 100}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
      className="w-16 shrink-0 rounded-control border border-(--bd) bg-(--field) px-1.5 py-0.5 text-right font-mono text-xs tabular-nums text-(--ink) focus-ring"
    />
  );
}
