/**
 * Parser for the tiny `qsim` gate DSL shared by the inline CircuitLab and the
 * WavefunctionScrubber. Both render from the same parsed Program, so a circuit
 * written in a GUIDE behaves identically in the static readout and the
 * scrubbable player.
 *
 * DSL (one instruction per line; a line starting with '#' is a comment):
 *   qubits 2      -- optional; inferred from the highest qubit index
 *   H 0
 *   CNOT 0 1      -- control, then target; CX is the same gate
 *   X q1          -- a qubit may carry the q prefix the gate chips display
 *   RY 0 theta    -- 'theta' binds the gate to the slider
 *   RX 0 1.5708   -- or a literal angle in radians
 *
 * The examples annotate with '--' rather than a trailing '#' deliberately: only
 * WHOLE-line comments are stripped (see the line filter below), so expectArity
 * treats a mid-line '#' as an extra token and rejects the instruction. The
 * annotations above are docblock prose, not parseable lines.
 */

import { type Op, NAMED_GATES } from "./math";
import { parseIndex, parseAngle } from "./parse-utils";
import { translateEn } from "@/i18n/translate";
import type { TFunction } from "@/i18n/types";

export const MAX_QUBITS = 4;

export interface ParsedGate {
  gate: string;
  target: number;
  control?: number;
  theta?: number;
  bound?: boolean; // true if theta is the slider-bound value
}

export interface Program {
  n: number;
  gates: ParsedGate[];
  hasTheta: boolean;
  error?: string;
  /** The 1-based source line the error is on; absent for a whole-program error. */
  errorLine?: number;
}

// Single-qubit gate names come straight from the math kernel's NAMED_GATES so
// the parser and the executor can't drift. RX/RY/RZ are parameterized rotations
// (functions, not in NAMED_GATES) so they stay listed explicitly.
export const SINGLE = new Set(Object.keys(NAMED_GATES));
export const ROT = new Set(["RX", "RY", "RZ"]);

/**
 * A qubit operand: a bare index ("0") or the "q0" spelling the gate chips
 * under every circuit display (widget-ui's gateLabel). A learner copying what
 * the page shows was told "X needs a target qubit" for "X q0". Only qubit
 * operands take the prefix; counts and angles stay plain numbers.
 */
function parseQubit(tok: string | undefined): ReturnType<typeof parseIndex> {
  return parseIndex(tok !== undefined && /^[qQ]\d/.test(tok) ? tok.slice(1) : tok);
}

/** Names accepted for another gate. CX is the textbook and Qiskit name for CNOT. */
const ALIASES: Record<string, string> = { CX: "CNOT" };

/**
 * The name the parser stores for a gate typed as `name`: upper-cased, with an
 * alias resolved ("cx" -> "CNOT"). Anything that compares gate names against a
 * parsed Program (an author's allowedGates whitelist) goes through this, so a
 * whitelist written ["CX"] admits the CNOT the parser stores for "CX 0 1".
 */
export function canonicalGateName(name: string): string {
  const typed = name.toUpperCase();
  return ALIASES[typed] ?? typed;
}

/** Every gate the parser knows (CX is accepted for CNOT). The /agents page lists these. */
export const GATE_NAMES: readonly string[] = [...Object.keys(NAMED_GATES), ...ROT, "CNOT"];
/** For the unknown-gate message. */
const KNOWN_GATES = GATE_NAMES.join(", ");

/**
 * Reject tokens past an instruction's arity. Without this the extra tokens are
 * dropped silently: `H 0 1` (a natural spelling of "H on both qubits") builds
 * a one-gate circuit, and `CNOT 0 1 2` (reaching for a Toffoli) builds a plain
 * CNOT — a wrong-but-silent circuit that the grader can only report as
 * "wrong", blaming the learner's physics for what was a syntax slip. This is
 * the same contract parseIndex/parseAngle already enforce one level down,
 * where trailing garbage INSIDE a token is refused for exactly this reason.
 */
function expectArity(parts: string[], arity: number, what: string, tr: TFunction): void {
  if (parts.length > arity) {
    throw new Error(tr("widgets.dsl.extraToken", { what, token: parts[arity] }));
  }
}

/**
 * `tr` words a syntax error in the reader's language. It defaults to English
 * for the callers that parse a lesson's own circuits, where an error is the
 * author's to read.
 */
export function parseProgram(source: string, tr: TFunction = translateEn): Program {
  // Each instruction keeps its 1-based line in the source, so an error can
  // name where it is.
  const lines = source
    .split("\n")
    .map((l, i) => ({ text: l.trim(), at: i + 1 }))
    .filter((l) => l.text.length > 0 && !l.text.startsWith("#"));
  let at: number | undefined;

  const gates: ParsedGate[] = [];
  let n = 0;
  let hasTheta = false;

  try {
    for (const line of lines) {
      at = line.at;
      const parts = line.text.split(/\s+/);
      const head = parts[0].toLowerCase();

      if (head === "qubits") {
        const got = parseIndex(parts[1]);
        if (!got.ok) throw new Error(tr("widgets.dsl.qubitsCount"));
        expectArity(parts, 2, "qubits", tr);
        n = Math.max(n, got.value);
        continue;
      }

      const typed = parts[0].toUpperCase();
      const gate = canonicalGateName(typed);

      if (gate === "CNOT") {
        const c = parseQubit(parts[1]);
        const t = parseQubit(parts[2]);
        if (!c.ok || !t.ok)
          throw new Error(tr("widgets.dsl.cnotNeeds", { gate: typed }));
        const control = c.value;
        const target = t.value;
        if (control === target) throw new Error(tr("widgets.dsl.cnotDiffer"));
        expectArity(parts, 3, "CNOT", tr);
        gates.push({ gate, target, control });
        n = Math.max(n, control + 1, target + 1);
      } else if (ROT.has(gate)) {
        const t = parseQubit(parts[1]);
        const tok = (parts[2] ?? "").toLowerCase();
        if (!t.ok || tok === "")
          throw new Error(tr("widgets.dsl.rotNeeds", { gate }));
        expectArity(parts, 3, gate, tr);
        const target = t.value;
        if (tok === "theta") {
          hasTheta = true;
          gates.push({ gate, target, bound: true });
        } else {
          const angle = parseAngle(parts[2]); // original-case token for the message
          if (!angle.ok) throw new Error(tr("widgets.dsl.badAngle", { gate, angle: parts[2] }));
          gates.push({ gate, target, theta: angle.value });
        }
        n = Math.max(n, target + 1);
      } else if (SINGLE.has(gate)) {
        const t = parseQubit(parts[1]);
        if (!t.ok) throw new Error(tr("widgets.dsl.singleNeeds", { gate }));
        expectArity(parts, 2, gate, tr);
        const target = t.value;
        gates.push({ gate, target });
        n = Math.max(n, target + 1);
      } else {
        throw new Error(tr("widgets.dsl.unknownGate", { gate: parts[0], known: KNOWN_GATES }));
      }
    }

    at = undefined;
    if (n < 1) n = 1;
    if (n > MAX_QUBITS) throw new Error(tr("widgets.dsl.maxQubits", { max: MAX_QUBITS }));
    return { n, gates, hasTheta };
  } catch (e) {
    return {
      n: 1,
      gates: [],
      hasTheta: false,
      error: (e as Error).message,
      ...(at !== undefined ? { errorLine: at } : {}),
    };
  }
}

export function opsFor(program: Program, theta: number): Op[] {
  return program.gates.map((g) => {
    if (g.gate === "CNOT") return { gate: "CNOT", target: g.target, control: g.control };
    if (ROT.has(g.gate))
      return { gate: g.gate, target: g.target, theta: g.bound ? theta : g.theta ?? 0 };
    return { gate: g.gate, target: g.target };
  });
}
