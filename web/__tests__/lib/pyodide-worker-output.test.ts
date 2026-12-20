/**
 * The lesson worker (public/pyodide.worker.js) must hand learner output over
 * with its line breaks. It used to register Pyodide's `batched` handler, which
 * strips the newline from every line, so `print(1); print(2)` reached the
 * runnable editor as "12" and a traceback collapsed into one line.
 *
 * The worker is a plain static script, so it is loaded here into a vm context
 * with a fake `self` and a fake interpreter. The fake honours the contract the
 * worker relies on: Python's own stream buffer hands bytes to the registered
 * `write` callback at each newline, holds a line without one until flushed,
 * and `runPython(... flush() ...)` empties it. web/e2e/runnable-editor.e2e.ts
 * proves the same thing on real Pyodide.
 */

import { readFileSync } from "fs";
import path from "path";
import vm from "vm";

const WORKER_SRC = readFileSync(
  path.join(__dirname, "..", "..", "public", "pyodide.worker.js"),
  "utf8"
);

type Msg = { type: string; id?: number; text?: string; value?: unknown; message?: string };
type Write = (buf: Uint8Array) => number;

/** A fake interpreter whose "programs" are JS functions keyed by source text. */
class FakePy {
  stdout: Write | null = null;
  stderr: Write | null = null;
  private pending = { out: "", err: "" };
  constructor(private programs: Record<string, (py: FakePy) => unknown>) {}

  setStdout(opts: { write?: Write; batched?: unknown }) {
    if (!opts.write) throw new Error("worker must register a byte-exact `write` handler");
    this.stdout = opts.write;
  }
  setStderr(opts: { write?: Write; batched?: unknown }) {
    if (!opts.write) throw new Error("worker must register a byte-exact `write` handler");
    this.stderr = opts.write;
  }
  toPy() {
    return { destroy() {} };
  }
  /** Python-side write: line-buffered, as sys.stdout is under Pyodide. */
  write(stream: "out" | "err", text: string) {
    this.pending[stream] += text;
    const cut = this.pending[stream].lastIndexOf("\n");
    if (cut >= 0) {
      this.sendBytes(stream, new TextEncoder().encode(this.pending[stream].slice(0, cut + 1)));
      this.pending[stream] = this.pending[stream].slice(cut + 1);
    }
  }
  /** Hand raw bytes to the registered callback (lets a test split a character). */
  sendBytes(stream: "out" | "err", bytes: Uint8Array) {
    (stream === "out" ? this.stdout : this.stderr)!(bytes);
  }
  async runPythonAsync(code: string) {
    const program = this.programs[code];
    if (!program) throw new Error(`no fake program for ${code}`);
    return program(this);
  }
  runPython(code: string) {
    if (!/sys\.stdout\.flush\(\)/.test(code)) throw new Error(`unexpected runPython: ${code}`);
    for (const stream of ["out", "err"] as const) {
      if (this.pending[stream]) {
        this.sendBytes(stream, new TextEncoder().encode(this.pending[stream]));
        this.pending[stream] = "";
      }
    }
  }
}

async function runInWorker(
  code: string,
  programs: Record<string, (py: FakePy) => unknown>
): Promise<Msg[]> {
  const posted: Msg[] = [];
  const self: { postMessage: (m: Msg) => void; onmessage?: (ev: { data: unknown }) => void } = {
    postMessage: (m) => posted.push(m),
  };
  const context = vm.createContext({ self, TextDecoder, TextEncoder, String, Error });
  vm.runInContext(WORKER_SRC, context);
  // `pyodide` is a script-scope `let` in the worker; a second script in the
  // same context shares that binding, which stands in for a finished boot.
  context.__fake = new FakePy(programs);
  vm.runInContext("pyodide = __fake;", context);
  self.onmessage!({ data: { type: "run", id: 7, code } });
  for (let i = 0; i < 20 && !posted.some((m) => m.type !== "output"); i++) {
    await new Promise((r) => setTimeout(r, 0));
  }
  return posted;
}

const outputOf = (msgs: Msg[]) =>
  msgs.filter((m) => m.type === "output").map((m) => m.text).join("");

describe("pyodide.worker.js output", () => {
  it("print(1); print(2) arrives as two lines", async () => {
    const msgs = await runInWorker("print(1); print(2)", {
      "print(1); print(2)": (py) => {
        py.write("out", "1\n");
        py.write("out", "2\n");
      },
    });
    expect(outputOf(msgs)).toBe("1\n2\n");
    expect(msgs[msgs.length - 1]).toEqual({ type: "result", id: 7, value: undefined });
  });

  it("keeps stderr's line breaks too, interleaved in the order written", async () => {
    const msgs = await runInWorker("warn", {
      warn: (py) => {
        py.write("out", "before\n");
        py.write("err", "Traceback (most recent call last):\n  File \"<exec>\", line 1\n");
        py.write("out", "after\n");
      },
    });
    expect(outputOf(msgs)).toBe(
      'before\nTraceback (most recent call last):\n  File "<exec>", line 1\nafter\n'
    );
  });

  it("flushes a line with no newline before posting the outcome", async () => {
    const msgs = await runInWorker("end", {
      end: (py) => {
        py.write("out", "1\n");
        py.write("out", "no newline");
      },
    });
    expect(outputOf(msgs)).toBe("1\nno newline");
    // The outcome is the LAST message, so the client has every byte of output
    // before it resolves the run.
    expect(msgs[msgs.length - 1].type).toBe("result");
  });

  it("posts output printed before an exception ahead of the error", async () => {
    const msgs = await runInWorker("boom", {
      boom: (py) => {
        py.write("out", "partial\n");
        throw new Error("ValueError: boom");
      },
    });
    expect(outputOf(msgs)).toBe("partial\n");
    expect(msgs[msgs.length - 1]).toEqual({ type: "error", id: 7, message: "ValueError: boom" });
  });

  it("decodes a multi-byte character split across two writes", async () => {
    const bytes = new TextEncoder().encode("é\n"); // 0xC3 0xA9 0x0A
    const msgs = await runInWorker("split", {
      split: (py) => {
        py.sendBytes("out", bytes.slice(0, 1));
        py.sendBytes("out", bytes.slice(1));
      },
    });
    expect(outputOf(msgs)).toBe("é\n");
  });
});
