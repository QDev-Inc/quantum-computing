/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { PredictWidget } from "@/components/quantum/predict-widget";
import { ExpectationWidget } from "@/components/quantum/expectation-widget";
import { CostEstimateWidget } from "@/components/quantum/cost-estimate-widget";
import { Challenge } from "@/components/quantum/challenge";
import { DebugCircuitWidget } from "@/components/quantum/debug-circuit-widget";
import { RunnableEditor } from "@/components/quantum/runnable-editor";
import { getCardState, gradeCard } from "@/lib/review-store";
import { epochDay } from "@/lib/review-schedule";
import { MAX_KEPT_CODE } from "@/lib/kept-work";

// Swap Monaco for a plain textarea so the runnable editor is driveable in jsdom.
jest.mock("@/components/code-editor", () => ({
  CodeEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea aria-label="code editor" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
jest.mock("@/lib/pyodide-run", () => ({ runPython: jest.fn() }));

const DAY = 86_400_000;
const today = () => epochDay(Date.now());

const flip = JSON.stringify({
  id: "k-flip",
  prompt: "X on |0⟩. Which outcome is most likely?",
  program: "X 0",
  mode: "top-outcome",
  hint: "X swaps |0⟩ and |1⟩.",
});
const bellStates = JSON.stringify({
  id: "k-bell",
  prompt: "Which basis states can this Bell circuit produce?",
  program: "H 0\nCNOT 0 1",
  mode: "nonzero-states",
});
const zOnPlus = JSON.stringify({
  id: "k-expect",
  prompt: "The circuit prepares |+⟩. What is the expectation of Z?",
  program: "H 0",
  observable: "Z 0",
  hint: "Z readings of +1 and −1 are equally likely.",
});
const ionq2000 = JSON.stringify({
  id: "k-cost",
  prompt: "One task of 2,000 shots on IonQ — what does it cost?",
  provider: "IonQ",
  shots: 2000,
});
const bellChallenge = JSON.stringify({
  id: "k-bell-challenge",
  prompt: "Prepare the Bell state Φ+ on 2 qubits.",
  qubits: 2,
  target: { program: "H 0\nCNOT 0 1" },
  starter: "H 0",
  allowedGates: ["H", "X", "CNOT"],
  hint: "Entangle after a Hadamard.",
});
const bellDebug = JSON.stringify({
  id: "k-bell-debug",
  prompt: "The Bell prep below never entangles the qubits. Fix it.",
  qubits: 2,
  broken: { program: "H 0\nCNOT 1 0" },
  target: { program: "H 0\nCNOT 0 1" },
  allowedGates: ["H", "X", "CNOT"],
  hint: "Which end of the CNOT is the control?",
});
const cell = 'print("hello")';

const lock = () => fireEvent.click(screen.getByRole("button", { name: /lock in/i }));
const keptKeys = () => Object.keys(localStorage).filter((k) => k.startsWith("ql-keep:"));
/** Everything under qc:*: the review store, solved flags, activity. */
const progress = () =>
  JSON.stringify(
    Object.entries(localStorage)
      .filter(([k]) => k.startsWith("qc:"))
      .sort(),
  );
/** A reload: the widget is mounted again over the same storage. */
function reload(view: { unmount: () => void }, ui: React.ReactElement) {
  view.unmount();
  return render(ui);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("a prediction after a reload", () => {
  it("shows the last pick and its verdict, with the reveal, and offers Try again", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    reload(first, <PredictWidget source={flip} />);

    expect(screen.getByText("Your answer: |1⟩. Correct.")).toBeInTheDocument();
    expect(screen.getByText("Correct")).toBeInTheDocument(); // the header chip
    expect(screen.getByLabelText(/simulated outcome/i)).toBeInTheDocument();
    expect(screen.getByText("X swaps |0⟩ and |1⟩.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "|1⟩" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /lock in/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("shows a miss as a miss", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|0⟩" }));
    lock();
    reload(first, <PredictWidget source={flip} />);
    expect(screen.getByText("Your answer: |0⟩. Not quite.")).toBeInTheDocument();
    expect(screen.getByText("Not quite")).toBeInTheDocument();
  });

  it("lists every state of a multi-state pick", () => {
    const first = render(<PredictWidget source={bellStates} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|11⟩" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" }));
    lock();
    reload(first, <PredictWidget source={bellStates} />);
    expect(screen.getByText("Your answer: |00⟩, |11⟩. Correct.")).toBeInTheDocument();
  });

  it("restoring does not grade, schedule or write anything", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    const before = progress();
    const card = getCardState("predict:k-flip");
    const kept = localStorage.getItem(keptKeys()[0]);

    reload(first, <PredictWidget source={flip} />);
    expect(screen.getByText("Your answer: |1⟩. Correct.")).toBeInTheDocument();
    expect(progress()).toBe(before);
    expect(getCardState("predict:k-flip")).toEqual(card);
    expect(localStorage.getItem(keptKeys()[0])).toBe(kept);
    // No schedule note: nothing was scheduled by this visit.
    expect(screen.queryByText(/Added to your review|Reviewed/)).not.toBeInTheDocument();
  });

  it("Try again gives a blank attempt, and focus goes to the options", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    reload(first, <PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/simulated outcome/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "|1⟩" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "|0⟩" })).toHaveFocus();
    expect(screen.getByRole("button", { name: /lock in/i })).toBeDisabled();
  });

  it("a commit after Try again does not move a card that is not due", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|0⟩" })); // a miss
    lock();
    const card = getCardState("predict:k-flip");
    reload(first, <PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    expect(getCardState("predict:k-flip")).toEqual(card);
    // The new pick is the one kept.
    expect(JSON.parse(localStorage.getItem(keptKeys()[0])!)).toMatchObject({ pick: [1], correct: true });
  });

  it("Try again right after a commit is offered too, in a lesson", () => {
    render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|0⟩" }));
    lock();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: /lock in/i })).toBeInTheDocument();
  });

  it("a card that is due starts blank, says why, and its commit is a clean grade", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    first.unmount();
    // The same card, as it stands once its day has come.
    localStorage.removeItem("qc:card:predict:k-flip");
    gradeCard("predict:k-flip", "good", Date.now() - DAY);
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 1, dueEpochDay: today() });

    render(<PredictWidget source={flip} />);
    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/simulated outcome/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Correct")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "|1⟩" })).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByText("You answered this before. It is due for review, so it starts blank."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    // Graded "good" on its own merits: nothing was shown first.
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 2, lapses: 0 });
  });

  it("a card that came due while its answer was on screen is graded as assisted", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    reload(first, <PredictWidget source={flip} />);
    expect(screen.getByText("Your answer: |1⟩. Correct.")).toBeInTheDocument();
    // The page stays open until the card is due.
    localStorage.removeItem("qc:card:predict:k-flip");
    gradeCard("predict:k-flip", "good", Date.now() - DAY);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    // Correct, with the answer just shown: a lapse, never "good".
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 0, lapses: 1 });
    expect(screen.getByText(/You looked at the answer first/)).toBeInTheDocument();
  });

  it("with no review card (progress cleared), the kept answer is not shown", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    first.unmount();
    localStorage.removeItem("qc:card:predict:k-flip");
    render(<PredictWidget source={flip} />);
    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /lock in/i })).toBeInTheDocument();
  });

  it.each([
    ["not JSON", "{oops"],
    ["a pick the widget has no option for", '{"v":1,"t":1,"h":"HASH","pick":[9],"correct":true}'],
    ["a record from another fence", '{"v":1,"t":1,"h":"nope","pick":[1],"correct":true}'],
    ["markup", '<img src=x onerror="alert(1)">'],
    ["an oversized value", "9".repeat(200_000)],
  ])("ignores %s and starts blank", (_name, raw) => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    first.unmount();
    const key = keptKeys()[0];
    const hash = JSON.parse(localStorage.getItem(key)!).h as string;
    localStorage.setItem(key, raw.replace("HASH", hash));

    render(<PredictWidget source={flip} />);
    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/simulated outcome/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /lock in/i })).toBeInTheDocument();
  });

  it("the expectation widget restores its pick", () => {
    const first = render(<ExpectationWidget source={zOnPlus} />);
    fireEvent.click(screen.getByRole("button", { name: "0.50" }));
    lock();
    const before = progress();
    reload(first, <ExpectationWidget source={zOnPlus} />);
    expect(screen.getByText("Your answer: 0.50. Not quite.")).toBeInTheDocument();
    expect(screen.getByLabelText(/what a measurement returns/i)).toBeInTheDocument();
    expect(progress()).toBe(before);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: /lock in/i })).toBeInTheDocument();
  });

  it("the cost estimate restores its pick", () => {
    const first = render(<CostEstimateWidget source={ionq2000} />);
    fireEvent.click(screen.getByRole("button", { name: "$160.30" }));
    lock();
    const before = progress();
    reload(first, <CostEstimateWidget source={ionq2000} />);
    expect(screen.getByText("Your answer: $160.30. Correct.")).toBeInTheDocument();
    expect(screen.getByLabelText(/itemized cost/i)).toBeInTheDocument();
    expect(progress()).toBe(before);
  });
});

describe("/review stays a blank attempt", () => {
  it.each([
    ["predict", <PredictWidget key="l" source={flip} />, <PredictWidget key="r" source={flip} surface="review" />, "|1⟩"],
    [
      "expectation",
      <ExpectationWidget key="l" source={zOnPlus} />,
      <ExpectationWidget key="r" source={zOnPlus} surface="review" />,
      "0.00",
    ],
    [
      "cost estimate",
      <CostEstimateWidget key="l" source={ionq2000} />,
      <CostEstimateWidget key="r" source={ionq2000} surface="review" />,
      "$160.30",
    ],
  ])("a kept %s answer is never shown on /review", (_name, lesson, review, answer) => {
    const first = render(lesson);
    fireEvent.click(screen.getByRole("button", { name: answer }));
    lock();
    reload(first, review);

    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
    expect(screen.queryByText("Correct")).not.toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument(); // no reveal panel
    expect(screen.getByRole("button", { name: answer })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: answer })).toBeEnabled();
    expect(screen.getByRole("button", { name: /lock in/i })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.queryByText(/due for review/)).not.toBeInTheDocument();
  });

  it("a commit on /review keeps nothing and offers no second try", () => {
    render(<PredictWidget source={flip} surface="review" />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    expect(keptKeys()).toEqual([]);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("a kept challenge draft is never shown on /review, and /review edits are not kept", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    const kept = localStorage.getItem(keptKeys()[0]);
    reload(first, <Challenge source={bellChallenge} surface="review" />);

    expect(screen.getByRole("textbox")).toHaveValue("H 0"); // the starter
    expect(screen.queryByText(/kept in this browser/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "X 0" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset to starter" }));
    expect(localStorage.getItem(keptKeys()[0])).toBe(kept);
  });

  it("a kept debug draft is never shown on /review", () => {
    const first = render(<DebugCircuitWidget source={bellDebug} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    reload(first, <DebugCircuitWidget source={bellDebug} surface="review" />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 1 0"); // the broken circuit
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "X 0" } });
    expect(JSON.parse(localStorage.getItem(keptKeys()[0])!).code).toBe("H 0\nCNOT 0 1");
  });
});

describe("an editor after a reload", () => {
  it("a challenge opens on the learner's last version and says so", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    const before = progress();
    reload(first, <Challenge source={bellChallenge} />);

    expect(screen.getByRole("textbox")).toHaveValue("H 0\nX 1");
    expect(screen.getByText("Your last version, kept in this browser.")).toBeInTheDocument();
    // Restored text is not graded: no verdict, and nothing written.
    expect(screen.queryByText(/Not quite|Solved/)).not.toBeInTheDocument();
    expect(progress()).toBe(before);
  });

  it("a solved challenge opens on the solving circuit while its card is not due", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    const card = getCardState("challenge:k-bell-challenge");
    expect(card).not.toBeNull();
    reload(first, <Challenge source={bellChallenge} />);

    expect(screen.getByText("Solved")).toBeInTheDocument(); // the set-once badge
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 0 1");
    expect(getCardState("challenge:k-bell-challenge")).toEqual(card);
  });

  it("a solved challenge whose card is due opens on the starter, and says why", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    first.unmount();
    localStorage.removeItem("qc:card:challenge:k-bell-challenge");
    gradeCard("challenge:k-bell-challenge", "good", Date.now() - DAY);

    render(<Challenge source={bellChallenge} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0");
    expect(
      screen.getByText("You solved this before. It is due for review, so the editor starts from the starter."),
    ).toBeInTheDocument();
  });

  it("an edit after a solve is a draft again, and comes back even when the card is due", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 0" } });
    first.unmount();
    localStorage.removeItem("qc:card:challenge:k-bell-challenge");
    gradeCard("challenge:k-bell-challenge", "good", Date.now() - DAY);
    render(<Challenge source={bellChallenge} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nX 0");
  });

  it("Reset to starter puts the starter back and forgets the kept version", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    reload(first, <Challenge source={bellChallenge} />);
    fireEvent.click(screen.getByRole("button", { name: "Reset to starter" }));

    expect(screen.getByRole("textbox")).toHaveValue("H 0");
    expect(screen.getByText("Editor restored to the starter.")).toBeInTheDocument();
    expect(screen.queryByText(/kept in this browser/)).not.toBeInTheDocument();
    expect(keptKeys()).toEqual([]);
  });

  it("typing the starter back by hand also forgets the kept version", () => {
    render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    expect(keptKeys()).toHaveLength(1);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    expect(keptKeys()).toEqual([]);
  });

  it("a fixture mount (persist off) reads and writes nothing", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    const kept = localStorage.getItem(keptKeys()[0]);
    reload(first, <Challenge source={bellChallenge} persist={false} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "X 0" } });
    expect(localStorage.getItem(keptKeys()[0])).toBe(kept);
  });

  it.each([
    ["not JSON", "{oops"],
    ["code that is not text", '{"v":1,"t":1,"h":"HASH","code":{"a":1}}'],
    ["a record from another fence", '{"v":1,"t":1,"h":"nope","code":"X 0"}'],
    ["an oversized value", `{"v":1,"t":1,"h":"HASH","code":"${"X 0 ".repeat(MAX_KEPT_CODE)}"}`],
  ])("ignores %s and opens on the starter", (_name, raw) => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    first.unmount();
    const key = keptKeys()[0];
    const hash = JSON.parse(localStorage.getItem(key)!).h as string;
    localStorage.setItem(key, raw.replace("HASH", hash));
    render(<Challenge source={bellChallenge} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0");
    expect(screen.queryByText(/kept in this browser/)).not.toBeInTheDocument();
  });

  it("text past the cap is not stored", () => {
    render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    expect(keptKeys()).toHaveLength(1);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\n".repeat(MAX_KEPT_CODE) } });
    expect(keptKeys()).toEqual([]);
  });

  it("a debug circuit opens on the learner's last version; its reset forgets it", () => {
    const first = render(<DebugCircuitWidget source={bellDebug} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1\nX 0" } });
    const before = progress();
    reload(first, <DebugCircuitWidget source={bellDebug} />);

    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 0 1\nX 0");
    expect(screen.getByText("Your last version, kept in this browser.")).toBeInTheDocument();
    expect(progress()).toBe(before);

    fireEvent.click(screen.getByRole("button", { name: /reset to the broken circuit/i }));
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 1 0");
    expect(keptKeys()).toEqual([]);
  });

  it("a fixed debug circuit whose card is due opens on the broken circuit", () => {
    const first = render(<DebugCircuitWidget source={bellDebug} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(getCardState("debug:k-bell-debug")).not.toBeNull();
    first.unmount();
    localStorage.removeItem("qc:card:debug:k-bell-debug");
    gradeCard("debug:k-bell-debug", "good", Date.now() - DAY);
    render(<DebugCircuitWidget source={bellDebug} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 1 0");
    expect(screen.getByText(/You solved this before/)).toBeInTheDocument();
  });

  it("a runnable cell opens on the learner's edit; Reset to starter forgets it", () => {
    const first = render(<RunnableEditor source={cell} />);
    fireEvent.change(screen.getByLabelText("code editor"), { target: { value: 'print("mine")' } });
    reload(first, <RunnableEditor source={cell} />);

    expect(screen.getByLabelText("code editor")).toHaveValue('print("mine")');
    expect(screen.getByText("Your last version, kept in this browser.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset to starter" }));
    expect(screen.getByLabelText("code editor")).toHaveValue(cell);
    expect(keptKeys()).toEqual([]);
  });

  it("a runnable cell whose starter changed opens on the new starter", () => {
    const first = render(<RunnableEditor source={cell} />);
    fireEvent.change(screen.getByLabelText("code editor"), { target: { value: 'print("mine")' } });
    reload(first, <RunnableEditor source={'print("hello, v2")'} />);
    expect(screen.getByLabelText("code editor")).toHaveValue('print("hello, v2")');
  });

  it("a runnable fixture mount (persist off) reads and writes nothing", () => {
    const first = render(<RunnableEditor source={cell} />);
    fireEvent.change(screen.getByLabelText("code editor"), { target: { value: 'print("mine")' } });
    const kept = localStorage.getItem(keptKeys()[0]);
    reload(first, <RunnableEditor source={cell} persist={false} />);
    expect(screen.getByLabelText("code editor")).toHaveValue(cell);
    fireEvent.change(screen.getByLabelText("code editor"), { target: { value: "x = 1" } });
    expect(localStorage.getItem(keptKeys()[0])).toBe(kept);
  });

  it("no kept work is ever written under qc:*", () => {
    render(<RunnableEditor source={cell} />);
    fireEvent.change(screen.getByLabelText("code editor"), { target: { value: 'print("mine")' } });
    expect(Object.keys(localStorage).every((k) => k.startsWith("ql-keep:anon:run:"))).toBe(true);
  });
});
