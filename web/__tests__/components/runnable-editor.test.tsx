/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { RunnableEditor } from "@/components/quantum/runnable-editor";
import { runPython } from "@/lib/pyodide-run";
import { parsePythonError } from "@/lib/python-error";
import {
  isPyodideBooted,
  PY_BOOT_NOTICE,
  PY_BOOT_SLOW_NOTICE,
  PY_RUNNING_NOTICE,
  PY_RUNNING_SLOW_NOTICE,
  PY_SLOW_NOTICE_MS,
} from "@/lib/pyodide-runtime";

// Swap Monaco for a plain textarea so the editor is driveable in jsdom.
jest.mock("@/components/code-editor", () => ({
  CodeEditor: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (v: string) => void;
  }) => (
    <textarea
      aria-label="code editor"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

jest.mock("@/lib/pyodide-run", () => ({ runPython: jest.fn() }));
// The status copy + the boot-vs-execute split come from the real runtime module;
// only the "is an interpreter already up?" predicate is scripted per test.
jest.mock("@/lib/pyodide-runtime", () => {
  const actual = jest.requireActual("@/lib/pyodide-runtime");
  return { ...actual, isPyodideBooted: jest.fn(() => false) };
});
const mockRunPython = runPython as jest.Mock;
const mockIsBooted = isPyodideBooted as jest.Mock;

afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mockIsBooted.mockReturnValue(false);
});

describe("RunnableEditor", () => {
  it("seeds the editor with the fenced source", () => {
    render(<RunnableEditor source="print('hi')" />);
    expect(screen.getByRole("textbox")).toHaveValue("print('hi')");
  });

  it("runs the current code and shows its output", async () => {
    mockRunPython.mockResolvedValue({ ok: true, output: "42\n" });
    render(<RunnableEditor source="print(6 * 7)" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText(/42/)).toBeInTheDocument();
    expect(mockRunPython).toHaveBeenCalledWith("print(6 * 7)");
  });

  it("surfaces a runtime error", async () => {
    mockRunPython.mockResolvedValue({
      ok: false,
      output: "",
      error: "NameError: name 'x' is not defined",
    });
    render(<RunnableEditor source="print(x)" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText(/NameError/)).toBeInTheDocument();
  });

  it("heads the panel Output after a run that worked", async () => {
    mockRunPython.mockResolvedValue({ output: "42\n" });
    render(<RunnableEditor source="print(6 * 7)" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText("Output")).toBeInTheDocument();
    expect(screen.queryByText("Error")).not.toBeInTheDocument();
  });

  it("heads the panel Error after a run that failed, and leads with the learner's line", async () => {
    // Before: the heading read "Output" either way, and the error opened with
    // a dozen frames of Pyodide's own files.
    const traceback =
      "Traceback (most recent call last):\n" +
      '  File "/lib/python313.zip/_pyodide/_base.py", line 411, in run_async\n' +
      "    coroutine = eval(self.code, globals, locals)\n" +
      '  File "<exec>", line 2\n' +
      "    print('a'\n" +
      "         ^\n" +
      "SyntaxError: '(' was never closed\n";
    mockRunPython.mockResolvedValue({
      output: "before\n",
      error: traceback,
      python: parsePythonError(traceback, "<exec>"),
    });
    render(<RunnableEditor source="x" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));

    expect(await screen.findByText("Error")).toBeInTheDocument();
    expect(screen.queryByText("Output")).not.toBeInTheDocument();
    expect(screen.getByText("Line 2: SyntaxError: '(' was never closed")).toBeInTheDocument();
    // What printed before the failure is kept, above the error.
    expect(screen.getByText(/before/)).toBeInTheDocument();

    // The whole trace is one disclosure away, closed to begin with.
    const summary = screen.getByText("Show full traceback");
    const details = summary.closest("details")!;
    expect(details).not.toHaveAttribute("open");
    expect(details).toHaveTextContent("_pyodide/_base.py");
    // Outside the disclosure, no Pyodide frame is on the page.
    const view = document.querySelector("[data-python-error]")!;
    expect(view).not.toHaveTextContent("_pyodide");
    // The caret keeps its column.
    expect(view.querySelector("pre")!.textContent).toBe("print('a'\n     ^");
    // The disclosure is a sibling of the live region, not inside it: an
    // atomic role="status" is read again in full when anything in it changes.
    const status = view.closest('[role="status"]')!;
    expect(status).not.toBeNull();
    expect(details.closest('[role="status"], [aria-live]')).toBeNull();
    expect(status).not.toHaveTextContent("_pyodide");
  });

  it("names the nearest caller only, however deep the call", async () => {
    // "Called from line 8, 5." read as a list with no order.
    const traceback =
      'Traceback (most recent call last):\n  File "<exec>", line 8, in <module>\n' +
      '  File "<exec>", line 5, in g\n  File "<exec>", line 2, in f\nZeroDivisionError: division by zero\n';
    mockRunPython.mockResolvedValue({ output: "", error: traceback, python: parsePythonError(traceback, "<exec>") });
    render(<RunnableEditor source="x" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText("Line 2: ZeroDivisionError: division by zero")).toBeInTheDocument();
    expect(screen.getByText("Called from line 5.")).toBeInTheDocument();
    expect(document.querySelector("[data-python-error]")).not.toHaveTextContent("line 8");
  });

  it("drops the traceback disclosure when the next run succeeds", async () => {
    const traceback =
      'Traceback (most recent call last):\n  File "<exec>", line 1, in <module>\nValueError: no\n';
    mockRunPython.mockResolvedValueOnce({ output: "", error: traceback, python: parsePythonError(traceback, "<exec>") });
    render(<RunnableEditor source="x" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText("Show full traceback")).toBeInTheDocument();
    mockRunPython.mockResolvedValueOnce({ output: "fine\n" });
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText(/fine/)).toBeInTheDocument();
    expect(screen.queryByText("Show full traceback")).not.toBeInTheDocument();
  });

  it("names the Braket gate when the code used the Qiskit one", async () => {
    const traceback =
      'Traceback (most recent call last):\n  File "<exec>", line 3, in <module>\n' +
      "AttributeError: 'Circuit' object has no attribute 'cx'\n";
    mockRunPython.mockResolvedValue({ output: "", error: traceback, python: parsePythonError(traceback, "<exec>") });
    render(<RunnableEditor source="x" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText("cx is the Qiskit name. Braket calls it cnot.")).toBeInTheDocument();
  });

  it("shows a failure that is not a traceback as written, with no disclosure", async () => {
    mockRunPython.mockResolvedValue({ output: "", error: "Execution stopped after 30 seconds." });
    render(<RunnableEditor source="x" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText("Execution stopped after 30 seconds.")).toBeInTheDocument();
    expect(screen.getByText("Error")).toBeInTheDocument();
    expect(screen.queryByText("Show full traceback")).not.toBeInTheDocument();
  });

  it("resets the editor back to the original source", () => {
    render(<RunnableEditor source="print('original')" />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "print('edited')" },
    });
    expect(screen.getByRole("textbox")).toHaveValue("print('edited')");
    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    expect(screen.getByRole("textbox")).toHaveValue("print('original')");
  });

  it("keeps an output status region mounted before any run (for screen readers)", () => {
    render(<RunnableEditor source="print(1)" />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("does not resurrect output from a run the learner reset away", async () => {
    let resolve!: (v: { ok: boolean; output: string }) => void;
    mockRunPython.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );
    render(<RunnableEditor source="print('x')" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    await act(async () => {
      resolve({ ok: true, output: "STALE OUTPUT\n" });
    });
    expect(screen.queryByText(/STALE OUTPUT/)).not.toBeInTheDocument();
  });

  it("disables Run while the code is executing", async () => {
    let resolve!: (v: { output: string }) => void;
    mockRunPython.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );
    render(<RunnableEditor source="print(1)" />);
    const runButton = screen.getByRole("button", { name: /run/i });
    fireEvent.click(runButton);
    await waitFor(() => expect(runButton).toBeDisabled());
    resolve({ output: "1\n" });
    await waitFor(() => expect(runButton).not.toBeDisabled());
  });

  it("keeps Run disabled after a Reset until the abandoned run actually settles", async () => {
    // Reset cannot cancel the worker. Re-enabling Run would queue the next run
    // behind the abandoned one on the module-global FIFO, so the learner would
    // watch a trivial snippet hang for the rest of the first run's 30s budget
    // and then be told an "earlier run timed out".
    let resolve!: (v: { output: string }) => void;
    mockRunPython.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );
    render(<RunnableEditor source="print(1)" />);
    const runButton = screen.getByRole("button", { name: /run/i });
    fireEvent.click(runButton);
    await waitFor(() => expect(runButton).toBeDisabled());

    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    expect(runButton).toBeDisabled();

    await act(async () => {
      resolve({ output: "STALE\n" });
    });
    // The run settled: Run is usable again and the abandoned output is discarded.
    expect(runButton).not.toBeDisabled();
    expect(screen.queryByText(/STALE/)).not.toBeInTheDocument();
  });
});

describe("RunnableEditor status copy", () => {
  function pending() {
    mockRunPython.mockReturnValue(new Promise(() => {}));
  }

  it("promises a boot only when the interpreter actually has to boot", async () => {
    pending();
    render(<RunnableEditor source="print(1)" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText(PY_BOOT_NOTICE)).toBeInTheDocument();
  });

  it("says it is running, not booting, once an interpreter is cached", async () => {
    // Runs 2..N of a session boot nothing and finish in milliseconds; the boot
    // sentence described something that was not happening.
    mockIsBooted.mockReturnValue(true);
    pending();
    render(<RunnableEditor source="print(1)" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText(PY_RUNNING_NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(PY_BOOT_NOTICE)).not.toBeInTheDocument();
  });

  it.each([
    [false, PY_BOOT_SLOW_NOTICE],
    [true, PY_RUNNING_SLOW_NOTICE],
  ])(
    "escalates the copy rather than sitting on it (booted=%s)",
    async (booted, escalated) => {
      // The waits behind this are real: 30s for a runaway loop, up to 150s if
      // both boot origins stall.
      jest.useFakeTimers();
      mockIsBooted.mockReturnValue(booted);
      pending();
      render(<RunnableEditor source="print(1)" />);
      fireEvent.click(screen.getByRole("button", { name: /run/i }));
      expect(screen.queryByText(escalated)).not.toBeInTheDocument();
      act(() => jest.advanceTimersByTime(PY_SLOW_NOTICE_MS));
      expect(screen.getByText(escalated)).toBeInTheDocument();
    }
  );

  it("drops the escalation once a run finishes", async () => {
    mockRunPython.mockResolvedValue({ output: "1\n" });
    render(<RunnableEditor source="print(1)" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(await screen.findByText(/1/)).toBeInTheDocument();
    expect(screen.queryByText(PY_BOOT_NOTICE)).not.toBeInTheDocument();
    expect(screen.queryByText(PY_BOOT_SLOW_NOTICE)).not.toBeInTheDocument();
  });
});

describe("RunnableEditor output scroll region", () => {
  it("adds no tab stop when the output fits", async () => {
    mockRunPython.mockResolvedValue({ output: "42\n" });
    render(<RunnableEditor source="print(6 * 7)" />);
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    await screen.findByText(/42/);
    // jsdom reports scrollWidth === clientWidth === 0, so it does not overflow.
    const wrapper = screen.getByRole("status").parentElement!;
    expect(wrapper.className).toContain("overflow-x-auto");
    expect(wrapper).not.toHaveAttribute("tabindex");
    expect(wrapper).not.toHaveAttribute("role");
  });

  it("becomes a labelled keyboard scroll region when a traceback overflows", async () => {
    // The house measure-then-expose idiom: fake an overflowing layout. Python
    // tracebacks and long print lines are exactly what overflows here, and a
    // keyboard-only reader could not scroll to see them.
    const scrollSpy = jest
      .spyOn(HTMLElement.prototype, "scrollWidth", "get")
      .mockReturnValue(900);
    const clientSpy = jest
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockReturnValue(343);
    try {
      mockRunPython.mockResolvedValue({
        output: "",
        error: "NameError: name 'x' is not defined",
      });
      render(<RunnableEditor source="print(x)" />);
      fireEvent.click(screen.getByRole("button", { name: /run/i }));
      await screen.findByText(/NameError/);
      const wrapper = screen.getByRole("status").parentElement!;
      expect(wrapper).toHaveAttribute("tabindex", "0");
      expect(wrapper).toHaveAttribute("role", "region");
      expect(wrapper).toHaveAttribute("aria-label", "Python output");
      expect(wrapper.className).toContain("focus-ring");
      // The live region is separate from the wrapper that carries the
      // scrolling. It is a <div> now: a failed run holds a disclosure, which a
      // <pre> may not contain, and the printed text keeps a <pre> of its own.
      expect(screen.getByRole("status").tagName).toBe("DIV");
      expect(screen.getByRole("status")).not.toBe(wrapper);
    } finally {
      scrollSpy.mockRestore();
      clientSpy.mockRestore();
    }
  });
});

describe("RunnableEditor plain-text mode", () => {
  beforeEach(() => localStorage.clear());

  it("swaps the editor for a named textarea and keeps the code", () => {
    render(<RunnableEditor source="print('hi')" persist={false} />);
    const toggle = screen.getByRole("button", { name: "Plain text" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "x = 2" } });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("textbox", { name: "Editable Python code" })).toHaveValue("x = 2");
    fireEvent.click(toggle);
    expect(screen.getByRole("textbox", { name: "code editor" })).toHaveValue("x = 2");
  });

  it("runs exactly the text typed into the plain field", async () => {
    mockRunPython.mockResolvedValue({ ok: true, output: "in 0\nin 1\nafter loop\n" });
    render(<RunnableEditor source="print('hi')" persist={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Plain text" }));
    const typed = "for i in range(2):\n    print('in', i)\nprint('after loop')\n";
    fireEvent.change(screen.getByRole("textbox", { name: "Editable Python code" }), {
      target: { value: typed },
    });
    fireEvent.click(screen.getByRole("button", { name: /^run$/i }));
    await screen.findByText(/after loop/);
    expect(mockRunPython).toHaveBeenCalledWith(typed);
  });

  it("Tab inserts four spaces until Escape arms it to leave", () => {
    render(<RunnableEditor source="" persist={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Plain text" }));
    const area = screen.getByRole("textbox", { name: "Editable Python code" }) as HTMLTextAreaElement;
    area.setSelectionRange(0, 0);
    expect(fireEvent.keyDown(area, { key: "Tab" })).toBe(false); // default prevented
    expect(area).toHaveValue("    ");
    fireEvent.keyDown(area, { key: "Escape" });
    expect(fireEvent.keyDown(area, { key: "Tab" })).toBe(true); // focus may move on
  });

  it("remembers the choice in this browser, outside qc:*", () => {
    const { unmount } = render(<RunnableEditor source="print(1)" persist={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Plain text" }));
    expect(localStorage.getItem("ql-editor-plain")).toBe("1");
    unmount();
    render(<RunnableEditor source="print(1)" persist={false} />);
    expect(screen.getByRole("button", { name: "Plain text" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("textbox", { name: "Editable Python code" })).toHaveValue("print(1)");
  });
});
