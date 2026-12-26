// Instant, in-browser Tier-A grading: build the learner's circuit and the
// reference circuit with the qcsim-parity kernel and compare their state
// vectors up to global phase. Zero network, zero backend — the moat.

import { simulate, statesApproxEqual, type Complex } from "@/components/quantum/math";
import {
  canonicalGateName,
  parseProgram,
  opsFor,
  MAX_QUBITS,
  type Program,
} from "@/components/quantum/qsim-dsl";
import { firstHint, type ChallengeSpec } from "./challenge-schema";

import type { PythonErrorInfo } from "./python-error";
import { translateEn } from "@/i18n/translate";
import type { TFunction } from "@/i18n/types";

export type GradeStatus = "solved" | "wrong" | "error";

export interface GradeResult {
  status: GradeStatus;
  message: string;
  /** On a solve, the size of the learner's circuit — the raw skill measurement. */
  metrics?: { gates: number; qubits: number };
  /**
   * Set on the one "error" a widget words for itself, so its copy can follow
   * the reader's language. "empty": the editor holds no gate at all.
   * "unchanged": see `states`.
   * "no-circuit": the Python ran and bound nothing to the name `circuit`.
   */
  reason?: "empty" | "unchanged" | "no-circuit";
  /**
   * On a miss, the state the learner's circuit made and the state it was
   * graded against, at one width, so the widget can draw them side by side.
   * "unchanged" marks a qdebug miss whose state is still the broken one: it
   * gets its own message, and no hint is spent on it.
   */
  states?: { learner: Complex[]; target: Complex[]; n: number };
  /**
   * Set when the learner's Python raised: the line, the exception and the
   * whole traceback, for the widget to lay out (see python-error.ts).
   */
  python?: PythonErrorInfo;
}

/**
 * How many qubits a circuit was graded on: the card's count, which can be more
 * than the circuit's own text uses. Undefined when nothing was graded.
 */
export function gradedQubits(result: GradeResult): number | undefined {
  return result.states?.n ?? result.metrics?.qubits;
}

/**
 * Pressing Check on an empty editor is not an answer. Grading it as "wrong"
 * showed the hint (which is close to the answer) before the learner had tried
 * anything, and counted a miss that turned their first real solve into "hard".
 * Both graders return this ungraded error instead, the same treatment
 * debug-circuit gives a Check of its untouched seed.
 */
export const EMPTY_PROGRAM: GradeResult = {
  status: "error",
  message: "Write at least one gate, one per line, as in H 0.",
  reason: "empty",
};

/**
 * The first gate in `parsed` that falls outside `allowedGates`, or null when the
 * program is clean (or the Rep declares no whitelist). Lives here, in the kernel
 * both graders already depend on, because debug-circuit-grade.ts had an
 * identical Set-and-scan of its own — two implementations of one rule, whose
 * learner-facing messages had already drifted ("this challenge" vs "this Rep").
 * The message stays at the CALL SITE so each Rep kind keeps its own noun.
 */
export function gateViolation(
  parsed: Program,
  allowedGates: string[] | undefined
): string | null {
  if (!allowedGates || allowedGates.length === 0) return null;
  // Canonical names on both sides: the parser stores "CX 0 1" as CNOT, so an
  // author's ["CX"] must admit it rather than refuse the gate it names.
  const allowed = new Set(allowedGates.map(canonicalGateName));
  for (const g of parsed.gates) {
    if (!allowed.has(canonicalGateName(g.gate))) return g.gate;
  }
  return null;
}

/** A validated, simulated reference circuit — or the reason it is unusable. */
export type ResolvedTarget = { state: Complex[]; n: number } | { error: string };

/**
 * Validate the AUTHOR's reference circuit and simulate it at the grading width.
 *
 * Both tiers ran a byte-identical copy of this gate (parse, reject a parse
 * error, reject a slider-bound theta, derive n, cap at MAX_QUBITS, simulate) and
 * both prior fixes to it had to be applied twice. Only the width contribution
 * genuinely differs between tiers, so it enters as `extraWidth`: gradeTs passes
 * `max(spec.qubits ?? 0, learner.n)`, gradePy passes the qubit count implied by
 * the length of the state vector its Python actually produced.
 */
export function resolveTarget(spec: ChallengeSpec, extraWidth: number): ResolvedTarget {
  const target = parseProgram(spec.target.program);
  // The reference circuit must be valid and fully concrete: a parse error or a
  // slider-bound `theta` would otherwise be graded against the wrong state
  // (opsFor passes theta=0, collapsing a bound rotation to the identity).
  if (target.error) {
    return { error: `This challenge's target circuit is invalid: ${target.error}` };
  }
  if (target.hasTheta) {
    return { error: "This challenge's target circuit must be concrete (no slider theta)." };
  }
  const n = Math.max(extraWidth, target.n, 1);
  // Defense-in-depth: the learner path is already hard-clamped in parseProgram,
  // but an author's spec.qubits/target.program is unbounded static content — cap
  // it so a typo (e.g. qubits: 30) degrades to a clear error instead of freezing
  // the tab on a 2**n allocation (and 1<<n overflows past 31 bits).
  if (n > MAX_QUBITS) {
    return {
      error: `This challenge is configured for ${n} qubits, beyond the ${MAX_QUBITS}-qubit limit for in-browser grading.`,
    };
  }
  return { state: simulate(opsFor(target, 0), n), n };
}

/**
 * Does the editor as the author ships it (the starter, often empty) already
 * prepare the target? This is the authoring guard's question (rep-schema), and
 * it is about the STATE, so it deliberately skips gradeTs's empty-editor rule:
 * an identity-on-|0⟩ target is still a free card when "I 0" solves it, even
 * though an empty Check no longer does.
 */
export function starterAlreadySolves(spec: ChallengeSpec): boolean {
  const starter = parseProgram(spec.starter);
  if (starter.error) return false;
  const resolved = resolveTarget(spec, Math.max(spec.qubits ?? 0, starter.n));
  if ("error" in resolved) return false;
  return statesApproxEqual(simulate(opsFor(starter, 0), resolved.n), resolved.state);
}

/**
 * `t` words the verdict in the reader's language. It defaults to English for
 * the callers that only read the status (the authoring guards).
 */
export function gradeTs(
  learnerSource: string,
  spec: ChallengeSpec,
  t: TFunction = translateEn,
): GradeResult {
  const learner = parseProgram(learnerSource, t);
  if (learner.error) {
    return { status: "error", message: t("widgets.grade.yourCircuit", { error: learner.error }) };
  }

  if (learner.gates.length === 0) return EMPTY_PROGRAM;

  const violation = gateViolation(learner, spec.allowedGates);
  if (violation) {
    return {
      status: "error",
      message: t("widgets.grade.gateNotAllowedChallenge", {
        gate: violation,
        allowed: spec.allowedGates!.join(", "),
      }),
    };
  }

  const resolved = resolveTarget(spec, Math.max(spec.qubits ?? 0, learner.n));
  if ("error" in resolved) {
    return { status: "error", message: resolved.error };
  }
  const { state: targetState, n } = resolved;
  const learnerState = simulate(opsFor(learner, 0), n);

  if (statesApproxEqual(learnerState, targetState)) {
    return {
      status: "solved",
      message: t("widgets.grade.correctCircuit"),
      metrics: { gates: learner.gates.length, qubits: n },
    };
  }
  return {
    status: "wrong",
    // The first tier only. The widget adds the recipe when the learner asks
    // for it or misses again.
    message: firstHint(spec) ?? t("widgets.grade.wrongCircuit"),
    states: { learner: learnerState, target: targetState, n },
  };
}
