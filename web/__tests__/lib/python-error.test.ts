import fs from "fs";
import path from "path";
import { ANGLE_LAST, exceptionText, parsePythonError, QISKIT_TO_BRAKET } from "@/lib/python-error";

// Tracebacks captured from the Pyodide build the site ships (Python 3.13),
// not written by hand: the frame layout, the `...<9 lines>...` elision and the
// caret art are what the parser has to read.
const PYODIDE_FRAMES = `Traceback (most recent call last):
  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async
    await CodeRunner(
    ...<9 lines>...
    .run_async(globals, locals)
  File "/lib/python313.zip/_pyodide/_base.py", line 411, in run_async
    coroutine = eval(self.code, globals, locals)
`;

const NAME_ERROR = `${PYODIDE_FRAMES}  File "<exec>", line 2, in <module>
NameError: name 'y' is not defined
`;

const SYNTAX_ERROR = `Traceback (most recent call last):
  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async
    await CodeRunner(
          ~~~~~~~~~~^
        source,
        ^^^^^^^
    ...<5 lines>...
        optimize=optimize,
        ^^^^^^^^^^^^^^^^^^
    )
    ^
  File "/lib/python313.zip/_pyodide/_base.py", line 285, in __init__
    self.ast = next(self._gen)
               ~~~~^^^^^^^^^^^
  File "/lib/python313.zip/_pyodide/_base.py", line 149, in _parse_and_compile_gen
    mod = compile(source, filename, mode, flags | ast.PyCF_ONLY_AST)
  File "<exec>", line 2
    print('a'
         ^
SyntaxError: '(' was never closed
`;

const NESTED = `${PYODIDE_FRAMES}  File "<exec>", line 4, in <module>
  File "<exec>", line 2, in f
ZeroDivisionError: division by zero
`;

// A graded challenge: the harness's frames are "<exec>", the learner's "<string>".
const GRADER_NAME_ERROR = `${PYODIDE_FRAMES}  File "<exec>", line 28, in <module>
  File "<exec>", line 15, in __grader_extract
  File "<string>", line 2, in <module>
NameError: name 'c' is not defined
`;

const GRADER_SYNTAX_ERROR = `${PYODIDE_FRAMES}  File "<exec>", line 28, in <module>
  File "<exec>", line 15, in __grader_extract
  File "<string>", line 2
    b = (
        ^
SyntaxError: '(' was never closed
`;

const GRADER_HARNESS_ONLY = `${PYODIDE_FRAMES}  File "<exec>", line 28, in <module>
  File "<exec>", line 19, in __grader_extract
AttributeError: 'list' object has no attribute 'state_vector'
`;

describe("parsePythonError", () => {
  it("finds the learner's line and the exception under Pyodide's frames", () => {
    const info = parsePythonError(NAME_ERROR, "<exec>")!;
    expect(info.line).toBe(2);
    expect(info.type).toBe("NameError");
    expect(info.message).toBe("name 'y' is not defined");
    expect(exceptionText(info)).toBe("NameError: name 'y' is not defined");
    expect(info.calledFrom).toEqual([]);
    expect(info.context).toBeNull();
  });

  it("keeps the whole traceback for the disclosure", () => {
    const info = parsePythonError(NAME_ERROR, "<exec>")!;
    expect(info.traceback).toContain("_pyodide/_base.py");
    expect(info.traceback.endsWith("NameError: name 'y' is not defined")).toBe(true);
  });

  it("shows a syntax error's source and caret, dedented so the caret still lines up", () => {
    const info = parsePythonError(SYNTAX_ERROR, "<exec>")!;
    expect(info.line).toBe(2);
    expect(info.type).toBe("SyntaxError");
    expect(info.message).toBe("'(' was never closed");
    expect(info.context).toBe("print('a'\n     ^");
  });

  it("points at the innermost line of the learner's code and lists what called it", () => {
    const info = parsePythonError(NESTED, "<exec>")!;
    expect(info.line).toBe(2);
    expect(info.calledFrom).toEqual([4]);
  });

  it("reads a challenge's line from the learner's source, not the harness's", () => {
    const info = parsePythonError(GRADER_NAME_ERROR, "<string>")!;
    // Line 2 of what the learner typed. 28 and 15 are harness lines.
    expect(info.line).toBe(2);
    expect(info.calledFrom).toEqual([]);
    expect(exceptionText(info)).toBe("NameError: name 'c' is not defined");
  });

  it("reads a challenge's syntax error the same way", () => {
    const info = parsePythonError(GRADER_SYNTAX_ERROR, "<string>")!;
    expect(info.line).toBe(2);
    expect(info.context).toBe("b = (\n    ^");
  });

  it("gives no line when the failure is not in the learner's code", () => {
    const info = parsePythonError(GRADER_HARNESS_ONLY, "<string>")!;
    expect(info.line).toBeNull();
    expect(info.type).toBe("AttributeError");
  });

  it("keeps a message that runs over several lines", () => {
    const info = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 1, in <module>\nValueError: first\nsecond\n`,
      "<exec>",
    )!;
    expect(info.message).toBe("first\nsecond");
  });

  it("reads an exception with no message", () => {
    const info = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 3, in <module>\nKeyboardInterrupt\n`,
      "<exec>",
    )!;
    expect(info.type).toBe("KeyboardInterrupt");
    expect(exceptionText(info)).toBe("KeyboardInterrupt");
  });

  it("reads the last traceback when one exception was raised while handling another", () => {
    const chained =
      `${PYODIDE_FRAMES}  File "<exec>", line 2, in <module>\nKeyError: 'a'\n\n` +
      "During handling of the above exception, another exception occurred:\n\n" +
      `${PYODIDE_FRAMES}  File "<exec>", line 4, in <module>\nRuntimeError: gave up\n`;
    const info = parsePythonError(chained, "<exec>")!;
    expect(info.line).toBe(4);
    expect(exceptionText(info)).toBe("RuntimeError: gave up");
    expect(info.traceback).toContain("KeyError: 'a'");
  });

  it("lists every caller in the learner's code, outermost first", () => {
    const deep =
      `${PYODIDE_FRAMES}  File "<exec>", line 8, in <module>\n` +
      '  File "<exec>", line 5, in g\n  File "<exec>", line 2, in f\nZeroDivisionError: division by zero\n';
    const info = parsePythonError(deep, "<exec>")!;
    expect(info.line).toBe(2);
    // The last is the call that reached the failing line.
    expect(info.calledFrom).toEqual([8, 5]);
  });

  // Captured from Python 3.13: an ExceptionGroup's traceback is a box, every
  // line behind "  | ", with one boxed section per sub-exception. No line of
  // it starts at column 0, so it used to be shown raw, Pyodide frames first.
  const GROUP = `  + Exception Group Traceback (most recent call last):
  |   File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async
  |     await CodeRunner(
  |     ...<9 lines>...
  |     .run_async(globals, locals)
  |   File "/lib/python313.zip/_pyodide/_base.py", line 411, in run_async
  |     coroutine = eval(self.code, globals, locals)
  |   File "<exec>", line 3, in <module>
  | ExceptionGroup: many (2 sub-exceptions)
  +-+---------------- 1 ----------------
    | ValueError: a
    +---------------- 2 ----------------
    | Traceback (most recent call last):
    |   File "<exec>", line 1, in <module>
    | TypeError: b
    +------------------------------------
`;

  it("reads an exception group's own line and message out of its box", () => {
    const info = parsePythonError(GROUP, "<exec>")!;
    expect(info.line).toBe(3);
    expect(info.type).toBe("ExceptionGroup");
    expect(info.message).toBe("many (2 sub-exceptions)");
    expect(info.calledFrom).toEqual([]);
    // The sub-exceptions stay in the full traceback.
    expect(info.traceback).toContain("| ValueError: a");
    expect(info.traceback).toContain("| TypeError: b");
  });

  it("reads a group raised inside a graded challenge", () => {
    const graded = GROUP.replace(
      '  |   File "<exec>", line 3, in <module>',
      '  |   File "<exec>", line 28, in <module>\n  |   File "<string>", line 3, in <module>',
    );
    expect(parsePythonError(graded, "<string>")!.line).toBe(3);
  });

  it("reads an ordinary exception raised while handling a group", () => {
    const chained =
      `${GROUP}\nDuring handling of the above exception, another exception occurred:\n\n` +
      `${PYODIDE_FRAMES}  File "<exec>", line 6, in <module>\nRuntimeError: gave up\n`;
    const info = parsePythonError(chained, "<exec>")!;
    expect(info.line).toBe(6);
    expect(exceptionText(info)).toBe("RuntimeError: gave up");
  });

  it("returns null for a message that is not a traceback", () => {
    expect(parsePythonError("Execution stopped after 30 seconds.", "<exec>")).toBeNull();
    expect(parsePythonError("boom", "<string>")).toBeNull();
  });
});

describe("Braket names for Qiskit ones", () => {
  const attr = (name: string) =>
    `${PYODIDE_FRAMES}  File "<exec>", line 3, in <module>\nAttributeError: 'Circuit' object has no attribute '${name}'\n`;

  it.each(Object.entries(QISKIT_TO_BRAKET).filter(([from]) => from !== "QuantumCircuit"))(
    "maps .%s to .%s",
    (from, to) => {
      expect(parsePythonError(attr(from), "<exec>")!.hint).toEqual({
        kind: "rename",
        from,
        to,
        angleLast: from === "cp" || from === "rzz",
      });
    },
  );

  it("offers a gate name on the Circuit class as well as on an instance", () => {
    const info = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 3, in <module>\nAttributeError: type object 'Circuit' has no attribute 'cx'\n`,
      "<exec>",
    )!;
    expect(info.hint).toEqual({ kind: "rename", from: "cx", to: "cnot", angleLast: false });
  });

  it("offers nothing for a missing attribute of anything but a Circuit", () => {
    // Real output for valid Braket, `task.id`, which qcsim does not implement.
    // `id` is in the map; calling it a Qiskit name here would be wrong.
    for (const owner of ["'_Task' object", "'Task' object", "'list' object", "module 'braket.circuits'"]) {
      const info = parsePythonError(
        `${PYODIDE_FRAMES}  File "<exec>", line 5, in <module>\nAttributeError: ${owner} has no attribute 'id'\n`,
        "<exec>",
      )!;
      expect(info.hint).toBeNull();
      expect(info.message).toBe(`${owner} has no attribute 'id'`);
    }
    // Nor for a class whose name merely ends in Circuit.
    const sub = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 5, in <module>\nAttributeError: 'MyCircuit' object has no attribute 'cx'\n`,
      "<exec>",
    )!;
    expect(sub.hint).toBeNull();
  });

  it("marks the renames whose angle moves to the end", () => {
    // Qiskit: cp(theta, control, target), rzz(theta, q1, q2). qcsim:
    // cphaseshift(control, target, angle), zz(q1, q2, angle). The signatures
    // are read from qcsim's source, so a change there fails here.
    const src = fs.readFileSync(path.resolve(__dirname, "../../../qcsim/src/qcsim/circuits.py"), "utf8");
    for (const from of ANGLE_LAST) {
      const to = QISKIT_TO_BRAKET[from];
      expect(to).toBeDefined();
      const params = new RegExp(`def ${to}\\(self,([^)]*)\\)`).exec(src)![1].split(",").map((s) => s.trim());
      expect(params.at(-1)).toMatch(/^angle\b/);
    }
    // And no other mapped gate takes an angle at all.
    for (const [from, to] of Object.entries(QISKIT_TO_BRAKET)) {
      if (to === "Circuit" || ANGLE_LAST.has(from)) continue;
      const params = new RegExp(`def ${to}\\(self,([^)]*)\\)`).exec(src)![1];
      expect(params).not.toMatch(/angle/);
    }
  });

  it("drops Python's own near-spelling guess where the Braket name is known", () => {
    // Real output: "…has no attribute 'cx'. Did you mean: 'cz'?" — the wrong gate.
    const info = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 3, in <module>\nAttributeError: 'Circuit' object has no attribute 'cx'. Did you mean: 'cz'?\n`,
      "<exec>",
    )!;
    expect(info.message).toBe("'Circuit' object has no attribute 'cx'");
    expect(info.hint).toEqual({ kind: "rename", from: "cx", to: "cnot", angleLast: false });
    expect(info.traceback).toContain("Did you mean: 'cz'?");
  });

  it("keeps Python's guess where there is no Braket name to give", () => {
    const info = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 3, in <module>\nAttributeError: 'Circuit' object has no attribute 'hh'. Did you mean: 'h'?\n`,
      "<exec>",
    )!;
    expect(info.message).toBe("'Circuit' object has no attribute 'hh'. Did you mean: 'h'?");
    expect(info.hint).toBeNull();
  });

  it("maps the QuantumCircuit class to Circuit", () => {
    const info = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 1, in <module>\nNameError: name 'QuantumCircuit' is not defined\n`,
      "<exec>",
    )!;
    expect(info.hint).toEqual({ kind: "rename", from: "QuantumCircuit", to: "Circuit", angleLast: false });
  });

  it("recognises an import of qiskit", () => {
    const info = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 1, in <module>\nModuleNotFoundError: No module named 'qiskit'\n`,
      "<exec>",
    )!;
    expect(info.hint).toEqual({ kind: "module" });
  });

  it("offers nothing for an attribute Braket never had another name for", () => {
    expect(parsePythonError(attr("frobnicate"), "<exec>")!.hint).toBeNull();
    // An inherited name on Object.prototype must not read as a mapping.
    expect(parsePythonError(attr("constructor"), "<exec>")!.hint).toBeNull();
  });

  it("does not read an undefined variable named cx as a gate", () => {
    const info = parsePythonError(
      `${PYODIDE_FRAMES}  File "<exec>", line 1, in <module>\nNameError: name 'cx' is not defined\n`,
      "<exec>",
    )!;
    expect(info.hint).toBeNull();
  });

  it("only offers names the browser runtime implements", () => {
    // qcsim/API.md's Circuit surface. A hint that names a second missing
    // attribute would be worse than none.
    const api = fs.readFileSync(path.resolve(__dirname, "../../../qcsim/API.md"), "utf8");
    for (const to of Object.values(QISKIT_TO_BRAKET)) {
      if (to === "Circuit") continue;
      expect(api).toContain(`.${to}(`);
    }
  });
});
