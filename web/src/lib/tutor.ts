/**
 * Public API for the "Ask the margin" lesson tutor's grounding/prompt logic.
 *
 * The implementation is single-sourced in lambda/tutor/tutor-core.mjs (so the
 * Lambda and the corpus builder import the exact same code). A prebuild step
 * (web `gen:tutor-core`, run by the pretest/prebuild hooks) copies that module
 * into the gitignored ./tutor-core.generated.ts, which this file re-exports.
 * There is no manual "keep in sync" — this module just re-exports the one copy.
 *
 * Only what the WEB actually consumes is re-exported. The prompt builders and
 * the section cap have no web caller: their behaviour is pinned where it runs,
 * in lambda/tutor/tutor-core.test.mjs, and re-testing a byte-for-byte copy of
 * the same source through this boundary bought a second, weaker suite rather
 * than more coverage. What this file DOES have to guarantee is that the copy is
 * faithful, which is what web/__tests__/lib/tutor.test.ts now asserts.
 *
 *  - The sentinels, TUTOR_CODES and MAX_QUESTION_CHARS cross the wire: the client
 *    scans for the sentinels, has a sentence for every code, and caps its textarea
 *    at the longest question the handler takes.
 *  - stripGuideForTutor is exercised over the REAL curriculum GUIDEs by
 *    web/__tests__/content/tutor-corpus.test.ts, so the grounding-corruption
 *    invariants fail in the web CI job too.
 */
import { TUTOR_CODES as CODES } from "./tutor-core.generated";
import { ROSTER, MODEL_LABELS, TRIAL_MODEL as FREE_MODEL, TRIAL_QUESTIONS as TRIAL } from "./tutor-billing.generated";

export {
  TUTOR_ERROR_SENTINEL,
  TUTOR_META_SENTINEL,
  MAX_QUESTION_CHARS,
  stripGuideForTutor,
} from "./tutor-core.generated";

// The generated modules are `@ts-nocheck`. Their shapes are declared here, once.
export const TUTOR_CODES = CODES as Record<
  | "sign_in"
  | "not_in_plan"
  | "not_enough_credits"
  | "spending_paused"
  | "trial_used"
  | "trial_day_limit"
  | "trial_off"
  | "trial_paused"
  | "rate_limited"
  | "duplicate"
  | "unavailable"
  | "unknown_lesson"
  | "bad_request"
  | "too_long"
  | "declined"
  | "failed",
  string
>;
export type TutorServerCode = keyof typeof TUTOR_CODES;

/**
 * Which models each plan has, as the server decides it (lambda/tutor/tutor-billing.mjs).
 * For copy only: the panel offers what the server's status answer lists.
 */
export const TUTOR_ROSTER: Record<string, string[] | undefined> = ROSTER;
export const TUTOR_MODEL_LABELS: Record<string, string | undefined> = MODEL_LABELS;
/** Free questions an account with no plan and no credits has, ever. */
export const TRIAL_QUESTIONS: number = TRIAL;
/** The model those questions use. */
export const TRIAL_MODEL: string = FREE_MODEL;
