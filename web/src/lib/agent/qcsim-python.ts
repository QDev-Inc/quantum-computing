/**
 * The playground's circuit language, written as qcsim (Braket-style) Python.
 *
 * One table, read by the /agents page (the mapping an agent follows to grade
 * a learner's playground circuit with qcsim) and by `qcsimPython`, which
 * writes each challenge and debug reference as runnable Python in the answers
 * file. qcsim, like Braket, sizes a circuit by the qubits its gates touch, so
 * a qubit the program declares but never touches gets an identity gate: the
 * state vector then has the width the site grades at.
 */
import { parseProgram } from "@/components/quantum/qsim-dsl";

/** Playground instruction -> qcsim call, in the order the /agents page lists them. */
export const PLAYGROUND_TO_QCSIM: ReadonlyArray<readonly [string, string]> = [
  ["H q", ".h(q)"],
  ["X q, Y q, Z q", ".x(q), .y(q), .z(q)"],
  ["S q, T q, I q", ".s(q), .t(q), .i(q)"],
  ["RX q a, RY q a, RZ q a", ".rx(q, a), .ry(q, a), .rz(q, a)"],
  ["CNOT c t (or CX c t)", ".cnot(c, t)"],
  ["qubits n", "an .i(q) for each qubit no gate touches"],
];

/** The import that makes `from braket.circuits import Circuit` work against qcsim. */
export const QCSIM_IMPORT = "import qcsim  # registers the braket.* module names";

/**
 * A playground program as Python that builds the same circuit, named
 * `circuit`. `width` is the register the site grades at; untouched qubits
 * below it get an identity. Throws on a program that does not parse or that
 * binds an angle to the slider (no reference does).
 */
export function qcsimPython(program: string, width?: number): string {
  const parsed = parseProgram(program);
  if (parsed.error) throw new Error(`qcsimPython: ${parsed.error}`);
  const n = Math.max(parsed.n, width ?? 0);
  const touched = new Set<number>();
  const calls: string[] = [];
  for (const g of parsed.gates) {
    if (g.bound) throw new Error("qcsimPython: a slider-bound angle has no fixed value");
    if (g.gate === "CNOT") {
      touched.add(g.control!).add(g.target);
      calls.push(`.cnot(${g.control}, ${g.target})`);
    } else if (g.gate === "RX" || g.gate === "RY" || g.gate === "RZ") {
      touched.add(g.target);
      calls.push(`.${g.gate.toLowerCase()}(${g.target}, ${String(g.theta ?? 0)})`);
    } else {
      touched.add(g.target);
      calls.push(`.${g.gate.toLowerCase()}(${g.target})`);
    }
  }
  for (let q = 0; q < n; q++) if (!touched.has(q)) calls.push(`.i(${q})`);
  return [QCSIM_IMPORT, "from braket.circuits import Circuit", "", `circuit = Circuit()${calls.join("")}`].join("\n");
}
