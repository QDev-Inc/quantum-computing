// Turn a Python traceback into what a learner can act on: the line of THEIR
// code that failed, the exception's type and its message.
//
// The interpreter's message is the whole traceback, and every one opens with
// the frames of the machinery that ran the code: Pyodide's own
// `_pyodide/_base.py` (four to fourteen lines of it, depending on the Python
// version's caret art) and, for a graded challenge, the grading harness. A
// learner with a missing bracket read all of that before reaching
// "SyntaxError". This module finds the learner's own frames and the final
// exception, and leaves the traceback whole for the disclosure that shows it.
//
// Pure: no React, no storage, no translation. The words ("Line 3", the Braket
// name hint) are put together by the component, in the reader's language.

/**
 * The pseudo-file Python reports for the learner's source.
 *   "<exec>"   — a ```runnable cell: Pyodide compiles the source itself.
 *   "<string>" — a graded challenge: the harness exec()s the source, and the
 *                harness's own frames are the "<exec>" ones.
 */
export type LearnerFile = "<exec>" | "<string>";

/** A Qiskit name the code reached for, and what to write here instead. */
export type BraketHint =
  | { kind: "rename"; from: string; to: string }
  | { kind: "module" };

export interface PythonErrorInfo {
  /** 1-based line of the learner's source where it failed; null when no frame is theirs. */
  line: number | null;
  /** Lines of the learner's own code the failing line was called from, outermost first. */
  calledFrom: number[];
  /** The exception class as Python printed it: "NameError". */
  type: string;
  /** The exception's message; empty for a bare `raise ValueError`. */
  message: string;
  /** The source line and caret Python prints under a syntax error, verbatim. */
  context: string | null;
  hint: BraketHint | null;
  /** The traceback exactly as the interpreter wrote it. */
  traceback: string;
}

const TRACEBACK_HEAD = "Traceback (most recent call last):";
const FRAME = /^ {2}File "([^"]*)", line (\d+)(?:, in (.+))?$/;
// `Type: message`, `pkg.Type: message` or a bare `Type`.
const EXCEPTION = /^([A-Za-z_][\w.]*)(?::\s?([\s\S]*))?$/;

/**
 * Method and class names carried over from Qiskit, mapped to what this
 * runtime answers to. Only names qcsim implements are offered (qcsim/API.md):
 * pointing a learner at a second missing attribute would be worse than
 * saying nothing.
 */
export const QISKIT_TO_BRAKET: Readonly<Record<string, string>> = {
  cx: "cnot",
  ccx: "ccnot",
  toffoli: "ccnot",
  cp: "cphaseshift",
  rzz: "zz",
  id: "i",
  QuantumCircuit: "Circuit",
};

function braketHint(type: string, message: string): BraketHint | null {
  if (type === "ModuleNotFoundError" || type === "ImportError") {
    return /No module named 'qiskit[\w.]*'/.test(message) ? { kind: "module" } : null;
  }
  const name =
    type === "AttributeError"
      ? /has no attribute '(\w+)'/.exec(message)?.[1]
      : type === "NameError"
        ? /name '(\w+)' is not defined/.exec(message)?.[1]
        : undefined;
  if (!name || !Object.hasOwn(QISKIT_TO_BRAKET, name)) return null;
  // A NameError for `cx` is a variable the learner forgot, not a gate.
  if (type === "NameError" && name !== "QuantumCircuit") return null;
  return { kind: "rename", from: name, to: QISKIT_TO_BRAKET[name] };
}

/** Drop the indent every line shares, so the caret still sits under its column. */
function dedent(lines: string[]): string {
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  return lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0)).join("\n");
}

/**
 * Read a traceback. Returns null for a message that is not one (a watchdog
 * notice, a boot failure), which the caller shows as written.
 */
export function parsePythonError(raw: string, learnerFile: LearnerFile): PythonErrorInfo | null {
  // An exception raised while handling another prints both tracebacks; the
  // last is the one that ended the run.
  const start = raw.lastIndexOf(TRACEBACK_HEAD);
  if (start === -1) return null;
  const lines = raw.slice(start).replace(/\s+$/, "").split("\n").slice(1);

  // Frames are `  File …` lines, each followed by more deeply indented source
  // and caret lines. The exception starts at the first line back at column 0.
  const learnerLines: number[] = [];
  let lastFrame = -1;
  let lastFrameIsLearners = false;
  let lastFrameHasScope = true;
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const frame = FRAME.exec(lines[i]);
    if (frame) {
      lastFrame = i;
      lastFrameIsLearners = frame[1] === learnerFile;
      lastFrameHasScope = frame[3] !== undefined;
      if (lastFrameIsLearners) learnerLines.push(Number(frame[2]));
    } else if (!lines[i].startsWith(" ") && lines[i] !== "") {
      end = i;
      break;
    }
  }
  if (end === lines.length) return null;

  const exception = EXCEPTION.exec(lines.slice(end).join("\n"));
  if (!exception) return null;
  const type = exception[1];
  const message = exception[2] ?? "";

  // A syntax error's location is a frame with no `in <scope>`; the lines
  // under it are the offending source and a caret, worth showing as they are.
  const context =
    lastFrameIsLearners && !lastFrameHasScope
      ? dedent(lines.slice(lastFrame + 1, end)) || null
      : null;

  const hint = braketHint(type, message);
  return {
    line: learnerLines.length ? learnerLines[learnerLines.length - 1] : null,
    calledFrom: learnerLines.slice(0, -1),
    type,
    // Python guesses at a near spelling ("Did you mean: 'cz'?" for `cx`). Where
    // the Braket name is known, that guess is the wrong gate; the traceback
    // keeps it.
    message: hint?.kind === "rename" ? message.replace(/\.? Did you mean: '[^']*'\?$/, "") : message,
    context,
    hint,
    traceback: raw.replace(/\s+$/, ""),
  };
}

/** "NameError: name 'y' is not defined", or the bare type when there is no message. */
export function exceptionText(info: Pick<PythonErrorInfo, "type" | "message">): string {
  return info.message ? `${info.type}: ${info.message}` : info.type;
}
