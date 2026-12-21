/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { Challenge } from "@/components/quantum/challenge";
import { gradePy } from "@/lib/pyodide-grader";
import { parsePythonError } from "@/lib/python-error";
import { LocaleProvider, LOCALE_STORAGE_KEY } from "@/i18n";

// The grader needs a live Pyodide; what the widget does with its verdicts
// does not. e2e/challenge-py-grader.e2e.ts runs the two together.
jest.mock("@/lib/pyodide-grader", () => ({ gradePy: jest.fn() }));
jest.mock("next/navigation", () => ({ usePathname: () => "/learn/01-foundations" }));
const mockGradePy = gradePy as jest.Mock;

const py = JSON.stringify({
  id: "py-errors-1",
  prompt: "Build the Bell state.",
  tier: "py",
  qubits: 2,
  target: { program: "H 0\nCNOT 0 1" },
  starter: "from braket.circuits import Circuit\ncircuit = Circuit()",
});

// What a challenge's traceback looks like: Pyodide's frames, the harness's
// two "<exec>" frames, then the learner's "<string>" one.
const TRACEBACK =
  "Traceback (most recent call last):\n" +
  '  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async\n' +
  "    await CodeRunner(\n" +
  '  File "<exec>", line 28, in <module>\n' +
  '  File "<exec>", line 15, in __grader_extract\n' +
  '  File "<string>", line 3, in <module>\n' +
  "AttributeError: 'Circuit' object has no attribute 'cx'\n";

// The button and the verdict word follow the reader's language.
async function check(locale: "en" | "es" = "en") {
  fireEvent.click(screen.getByRole("button", { name: locale === "es" ? "Comprobar" : "Check" }));
  await screen.findByText(locale === "es" ? "No se pudo comprobar" : "Could not check");
}

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
});

describe("a Python challenge's errors", () => {
  it("leads with the learner's line and keeps the harness out of sight", async () => {
    mockGradePy.mockResolvedValue({
      status: "error",
      message: `Your code raised: ${TRACEBACK}`,
      python: parsePythonError(TRACEBACK, "<string>"),
    });
    render(<Challenge source={py} />);
    await check();

    expect(
      screen.getByText("Line 3: AttributeError: 'Circuit' object has no attribute 'cx'"),
    ).toBeInTheDocument();
    expect(screen.getByText("cx is the Qiskit name. Braket calls it cnot.")).toBeInTheDocument();

    const view = document.querySelector("[data-python-error]")!;
    const details = document.querySelector("details[data-python-traceback]")!;
    expect(details).not.toHaveAttribute("open");
    // The trace is whole, line breaks and all, inside the disclosure…
    expect(details.querySelector("pre")!.textContent).toBe(TRACEBACK.trimEnd());
    expect(details.querySelector("pre")!.className).toContain("whitespace-pre");
    // …and nowhere else.
    expect(view).not.toHaveTextContent("__grader_extract");
    expect(view).not.toHaveTextContent("_pyodide");
    expect(screen.queryByText(/Your code raised/)).not.toBeInTheDocument();
  });

  it("keeps the traceback out of the live region that announces the verdict", async () => {
    // role="status" is polite and atomic: a change anywhere inside it is read
    // again in full. Opened in there, the disclosure queued every Pyodide and
    // harness frame for speech.
    mockGradePy.mockResolvedValue({
      status: "error",
      message: `Your code raised: ${TRACEBACK}`,
      python: parsePythonError(TRACEBACK, "<string>"),
    });
    render(<Challenge source={py} />);
    await check();
    const status = document.querySelector("[data-python-error]")!.closest('[role="status"]')!;
    expect(status).not.toBeNull();
    const details = document.querySelector("details[data-python-traceback]") as HTMLDetailsElement;
    expect(details.closest('[role="status"], [aria-live]')).toBeNull();
    expect(status.querySelector("details")).toBeNull();
    const before = status.textContent;
    details.open = true;
    expect(status.textContent).toBe(before);
    expect(status).not.toHaveTextContent("__grader_extract");
  });

  it("gives the argument order with a rename that moves the angle", async () => {
    const tb = TRACEBACK.replace(/'cx'/g, "'cp'");
    mockGradePy.mockResolvedValue({
      status: "error",
      message: `Your code raised: ${tb}`,
      python: parsePythonError(tb, "<string>"),
    });
    render(<Challenge source={py} />);
    await check();
    expect(
      screen.getByText(
        "cp is the Qiskit name. Braket calls it cphaseshift and takes the angle last, after the qubits.",
      ),
    ).toBeInTheDocument();
  });

  it("says to name the circuit when the code ran and bound nothing to circuit", async () => {
    mockGradePy.mockResolvedValue({
      status: "error",
      message: "Assign your circuit to a variable named circuit.",
      reason: "no-circuit",
    });
    render(<Challenge source={py} />);
    await check();
    expect(screen.getByText("Assign your circuit to a variable named circuit.")).toBeInTheDocument();
    expect(document.querySelector("[data-python-error]")).toBeNull();
  });

  it("says it in Spanish for a Spanish reader", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    mockGradePy.mockResolvedValue({
      status: "error",
      message: `Your code raised: ${TRACEBACK}`,
      python: parsePythonError(TRACEBACK, "<string>"),
    });
    render(
      <LocaleProvider>
        <Challenge source={py} />
      </LocaleProvider>,
    );
    await check("es");
    expect(
      screen.getByText("Línea 3: AttributeError: 'Circuit' object has no attribute 'cx'"),
    ).toBeInTheDocument();
    expect(screen.getByText("cx es el nombre en Qiskit. Braket lo llama cnot.")).toBeInTheDocument();
    expect(screen.getByText("Mostrar el traceback completo")).toBeInTheDocument();
  });

  it("keeps the line breaks of a message that is not a traceback", async () => {
    mockGradePy.mockResolvedValue({ status: "error", message: "first line\nsecond line" });
    render(<Challenge source={py} />);
    await check();
    const message = screen.getByText(/first line/);
    expect(message.textContent).toBe("first line\nsecond line");
    expect(message.className).toContain("whitespace-pre-wrap");
  });
});
