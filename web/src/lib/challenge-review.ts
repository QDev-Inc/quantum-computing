// Adapter that turns a solved ```qchallenge into a spaced-repetition card.
// Pure functions only — no React, no storage, no clock — so the mapping from an
// objective grade to a review Rating is trivially unit-testable. The widget
// (challenge.tsx) and the store (review-store.ts) supply the effects.

import type { Grade, Rating } from "./review-schedule";
import type { CardKind } from "./review-store";
import { translateEn } from "@/i18n/translate";
import type { TFunction } from "@/i18n/types";

/**
 * Review-card id for a graded Rep: `<kind>:<id>`, so a Rep can never collide
 * with an authored ```qcard — or with another kind's Rep — sharing the same
 * `qc:card:` key space.
 *
 * Typed against `CardKind`, deliberately mirroring `solvedFlagKey(kind, id)` in
 * use-persistent-solved.ts (which builds the sibling `qc:<kind>:<id>` flag key
 * from the same vocabulary). The six one-line per-kind builders this replaces
 * took and returned bare `string`, so nothing tied the prefix vocabulary to the
 * union: a seventh kind could be added to CardKind, KIND_LABELS and LIVE_WIDGETS
 * while its id builder silently used a prefix that matched nothing.
 *
 * Each widget passes the SAME literal it already passes to usePersistentSolved
 * on the adjacent line, so the two key spaces are provably built from one
 * typed vocabulary.
 */
export function cardIdFor(kind: CardKind, id: string): string {
  return `${kind}:${id}`;
}

/**
 * `cardIdFor("challenge", id)`. Retained as a named alias only because
 * challenge.tsx is owned by a concurrent workstream; migrate it to `cardIdFor`
 * and delete this.
 */
export function challengeCardId(challengeId: string): string {
  return cardIdFor("challenge", challengeId);
}

/**
 * Map an objective challenge solve to a spaced-repetition rating. The grader is
 * binary (solved/wrong), so difficulty is inferred from how many genuine wrong
 * attempts preceded the solve: a clean first solve is "good"; any struggle is
 * "hard". "easy" is reserved for the learner's explicit self-rating on the
 * /review page, where it means something the grader can't observe.
 *
 * `assisted`: the learner opened /review's "Stuck? Show a correct answer"
 * before solving. Copying a shown answer proves nothing about recall, so the
 * attempt is the lapse it stands in for: "again", back tomorrow. Grading it
 * "good" used to double the interval of a card the learner could not recall.
 */
export function ratingForSolve(wrongAttempts: number, assisted = false): Rating {
  if (assisted) return "again";
  return wrongAttempts <= 0 ? "good" : "hard";
}

/**
 * A human-readable recall answer derived from a challenge's target circuit, so
 * the /review page can render the challenge as a recall card. The multi-line DSL
 * is collapsed onto one inline-code line because ReviewCard renders `code` spans
 * but not fenced blocks, and a raw newline would collapse to a space in the <p>.
 */
export function challengeReviewAnswer(program: string, t: TFunction = translateEn): string {
  const steps = program
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return steps.length
    ? t("widgets.answer.circuit", { steps: steps.join("; ") })
    : t("widgets.answer.seeLesson");
}

/**
 * Map a predict-then-run commit to a rating. Unlike a challenge, a prediction is
 * one irreversible shot — once the outcome is revealed a retry is trivially
 * correct — so ratingForSolve's retry model does not apply: a correct prediction
 * is "good", and a genuine miss is exactly an FSRS lapse ("again"). So is a
 * correct commit with the answer shown (`assisted`, as in ratingForSolve).
 * `guessed`: the learner said they were guessing before they committed.
 */
export function ratingForPrediction(correct: boolean, assisted = false, guessed = false): Grade {
  // A correct commit made with the answer shown on /review is not a recall.
  if (!correct || assisted) return "again";
  // A commit the learner marked as a guess. With two options a blind pick is
  // right half the time, and "good" would push a card they could not explain
  // days out. "guess" keeps it close without calling a right answer a lapse:
  // it is "hard", and on a new card it is not the learning step either, since
  // "hard" and "good" both mean one day there (see Grade in review-schedule).
  return guessed ? "guess" : "good";
}

/**
 * How few options make a single pick a plausible guess. Predictions with this
 * many or fewer ask the learner whether they are sure (see ConfidenceToggle);
 * past it, a blind pick is unlikely enough to take at face value.
 */
export const GUESSABLE_OPTIONS = 4;

/** True when a prediction with `optionCount` options should ask for confidence. */
export function asksConfidence(optionCount: number): boolean {
  return optionCount >= 2 && optionCount <= GUESSABLE_OPTIONS;
}

// Which rating adapter each remaining kind uses, recorded once instead of in
// six near-identical builder docstrings:
//   bloch  — retryable like a challenge (adjust and Check again) -> ratingForSolve
//   debug  — retryable like a challenge (edit the broken circuit) -> ratingForSolve,
//            and its recall answer reuses challengeReviewAnswer, since for a debug
//            Rep too "the answer" is a correct circuit
//   cost   — one irreversible commit; once the breakdown is revealed a retry is
//            trivially correct -> ratingForPrediction
//   expect — one irreversible commit, for the same reason -> ratingForPrediction
