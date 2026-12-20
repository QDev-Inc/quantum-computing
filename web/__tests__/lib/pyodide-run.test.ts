import { runPython } from "@/lib/pyodide-run";
import { getPyodide, runSerialized } from "@/lib/pyodide-runtime";

jest.mock("@/lib/pyodide-runtime", () => ({
  getPyodide: jest.fn(),
  runSerialized: jest.fn(),
  // The learner-facing prefix is single-sourced from the runtime module (the
  // grader shows the same sentence), so the mock has to carry it too.
  PY_BOOT_FAILURE_PREFIX: jest.requireActual("@/lib/pyodide-runtime")
    .PY_BOOT_FAILURE_PREFIX,
}));
const mockGetPyodide = getPyodide as jest.Mock;
const mockRunSerialized = runSerialized as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetPyodide.mockResolvedValue({}); // a booted interpreter (opaque here)
});

describe("runPython", () => {
  it("returns captured stdout on success", async () => {
    mockRunSerialized.mockImplementation(async (_py, _code, onOutput) => {
      onOutput("hello world\n");
    });
    const result = await runPython("print('hello world')");
    // `error` is the ONLY success discriminant — absent means the run succeeded.
    // There used to be a sibling `ok: boolean` no consumer ever read.
    expect(result).toEqual({ output: "hello world\n" });
    expect(result.error).toBeUndefined();
  });

  it("keeps each streamed line's newline: print(1); print(2) is two lines", async () => {
    // The worker streams Python's bytes as written (see
    // pyodide-worker-output.test.ts); joining them must not add or drop anything.
    mockRunSerialized.mockImplementation(async (_py, _code, onOutput) => {
      onOutput("1\n");
      onOutput("2\n");
    });
    expect(await runPython("print(1); print(2)")).toEqual({ output: "1\n2\n" });
  });

  it("reports the raised error when the code throws", async () => {
    mockRunSerialized.mockRejectedValue(
      new Error("NameError: name 'x' is not defined")
    );
    const result = await runPython("print(x)");
    expect(result.error).toMatch(/NameError/);
  });

  it("reads a traceback into the learner's line and the exception", async () => {
    const traceback =
      "Traceback (most recent call last):\n" +
      '  File "/lib/python313.zip/_pyodide/_base.py", line 411, in run_async\n' +
      "    coroutine = eval(self.code, globals, locals)\n" +
      '  File "<exec>", line 2, in <module>\n' +
      "NameError: name 'x' is not defined\n";
    mockRunSerialized.mockRejectedValue(new Error(traceback));
    const result = await runPython("a = 1\nprint(x)");
    expect(result.error).toBe(traceback);
    expect(result.python).toMatchObject({ line: 2, type: "NameError", message: "name 'x' is not defined" });
  });

  it("leaves a failure that is not a traceback as its message alone", async () => {
    mockRunSerialized.mockRejectedValue(new Error("Execution stopped after 30 seconds."));
    const result = await runPython("while True: pass");
    expect(result.python).toBeUndefined();
    expect(result.error).toBe("Execution stopped after 30 seconds.");
  });

  it("preserves any output printed before an exception", async () => {
    mockRunSerialized.mockImplementation(async (_py, _code, onOutput) => {
      onOutput("partial\n");
      throw new Error("boom");
    });
    const result = await runPython("print('partial'); raise Exception('boom')");
    expect(result.error).toBe("boom");
    expect(result.output).toBe("partial\n");
  });

  it("returns a friendly error when Python can't boot", async () => {
    mockGetPyodide.mockRejectedValue(new Error("network down"));
    const result = await runPython("print(1)");
    expect(result.error).toMatch(/couldn't start python/i);
    expect(result.error).toContain("network down");
  });
});
