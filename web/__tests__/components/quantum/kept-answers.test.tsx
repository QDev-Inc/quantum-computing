/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { PredictWidget } from "@/components/quantum/predict-widget";
import { ExpectationWidget } from "@/components/quantum/expectation-widget";
import { CostEstimateWidget } from "@/components/quantum/cost-estimate-widget";
import { Challenge } from "@/components/quantum/challenge";
import { DebugCircuitWidget } from "@/components/quantum/debug-circuit-widget";
import { RunnableEditor } from "@/components/quantum/runnable-editor";
import { getCardState, gradeCard } from "@/lib/review-store";
import { epochDay } from "@/lib/review-schedule";
import { MAX_KEPT_CODE } from "@/lib/kept-work";
import { gradePy } from "@/lib/pyodide-grader";
import { wasPeeked } from "@/lib/review-peek";

// Swap Monaco for a plain textarea so the runnable editor is driveable in jsdom.
jest.mock("@/components/code-editor", () => ({
  CodeEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea aria-label="code editor" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
jest.mock("@/lib/pyodide-run", () => ({ runPython: jest.fn() }));
jest.mock("@/lib/pyodide-grader", () => ({ gradePy: jest.fn() }));

const DAY = 86_400_000;
// The clock every module reads. Noon UTC, so a test picks its own midnight.
const NOON = Date.UTC(2026, 11, 20, 12);
let now = NOON;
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
  now = NOON;
  jest.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());

const DUE_ANSWER =
  "You answered this before. It is due for review, so it starts blank. If you look at your last answer first, this card comes back tomorrow.";
const DUE_VERSION =
  "You solved this before. It is due for review, so the editor starts from the starter. If you look at your last version first, this card comes back tomorrow.";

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
    // The next day: the card is due.
    now += DAY;
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 1, dueEpochDay: today() });

    render(<PredictWidget source={flip} />);
    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/simulated outcome/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Correct")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "|1⟩" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(DUE_ANSWER)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show my last answer" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    // Graded "good" on its own merits: nothing was shown first.
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 2, lapses: 0 });
  });

  it("an answer given minutes before midnight UTC is already due after it, and can be asked for", () => {
    now = Date.UTC(2026, 11, 20, 23, 50);
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    first.unmount();
    now = Date.UTC(2026, 11, 21, 0, 10);

    render(<PredictWidget source={flip} />);
    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
    expect(screen.getByText(DUE_ANSWER)).toBeInTheDocument();
    expect(wasPeeked("predict:k-flip")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Show my last answer" }));
    expect(screen.getByText("Your answer: |1⟩. Correct.")).toBeInTheDocument();
    expect(screen.getByLabelText(/simulated outcome/i)).toBeInTheDocument();
    expect(screen.queryByText(DUE_ANSWER)).not.toBeInTheDocument();
    // Looking is recorded where every widget reads it, and survives a reload.
    expect(wasPeeked("predict:k-flip")).toBe(true);
    // Nothing is graded by looking.
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 1, lapses: 0 });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    // Correct after looking: a lapse, back tomorrow, as the note said.
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 0, lapses: 1, dueEpochDay: today() + 1 });
    expect(screen.getByText(/You looked at the answer first/)).toBeInTheDocument();
  });

  it("looking at a due answer still counts after a reload", () => {
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    first.unmount();
    now += DAY;
    const second = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "Show my last answer" }));
    reload(second, <PredictWidget source={flip} />);

    // Blank again, and the commit is graded as assisted.
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 0, lapses: 1 });
  });

  it("an answer given on /review since replaces the lesson's older pick: nothing is shown", () => {
    // Missed in the lesson.
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|0⟩" }));
    lock();
    first.unmount();
    // Answered correctly on /review the next day.
    now += DAY;
    const review = render(<PredictWidget source={flip} surface="review" />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    expect(getCardState("predict:k-flip")).toMatchObject({ reps: 1, lapses: 1 });
    review.unmount();

    render(<PredictWidget source={flip} />);
    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
    expect(screen.queryByText("Not quite")).not.toBeInTheDocument();
    expect(screen.queryByText(/due for review/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /lock in/i })).toBeInTheDocument();
  });

  it("a pick kept in English is shown in the Spanish lesson: only the translated text differs", () => {
    const spanish = JSON.stringify({ ...JSON.parse(flip), prompt: "X sobre |0⟩.", hint: "X intercambia." });
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    reload(first, <PredictWidget source={spanish} />);
    expect(screen.getByText("Your answer: |1⟩. Correct.")).toBeInTheDocument();
  });

  it("a pick kept for another circuit is not shown", () => {
    const changed = JSON.stringify({ ...JSON.parse(flip), program: "H 0\nH 0" });
    const first = render(<PredictWidget source={flip} />);
    fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
    lock();
    reload(first, <PredictWidget source={changed} />);
    expect(screen.queryByText(/Your answer:/)).not.toBeInTheDocument();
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
    now += DAY;

    render(<Challenge source={bellChallenge} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0");
    expect(screen.getByText(DUE_VERSION)).toBeInTheDocument();
  });

  // This replaces "an edit after a solve is a draft again, and comes back
  // even when the card is due". That rule let a solution with one keystroke
  // added come back on a due card, where one Check earned a clean "good".
  it.each([
    ["a trailing newline", "H 0\nCNOT 0 1\n"],
    ["a trailing space", "H 0\nCNOT 0 1 "],
    ["another draft", "H 0\nX 0"],
  ])("a solve followed by %s is not handed back once the card is due", (_name, edited) => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: edited } });
    expect(JSON.parse(localStorage.getItem(keptKeys()[0])!)).toMatchObject({ code: edited, solved: false });
    first.unmount();
    now += DAY;

    render(<Challenge source={bellChallenge} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0");
    expect(screen.queryByText("Your last version, kept in this browser.")).not.toBeInTheDocument();
    expect(screen.getByText(DUE_VERSION)).toBeInTheDocument();

    // Solved from the starter, with nothing shown: a clean grade.
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(getCardState("challenge:k-bell-challenge")).toMatchObject({ reps: 2, lapses: 0 });
  });

  it("Show my last version puts the kept text back, and the solve after it is a lapse", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1\n" } });
    first.unmount();
    now += DAY;

    render(<Challenge source={bellChallenge} />);
    const before = progress();
    fireEvent.click(screen.getByRole("button", { name: "Show my last version" }));
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 0 1\n");
    expect(screen.getByText("Your last version, kept in this browser.")).toBeInTheDocument();
    expect(screen.queryByText(DUE_VERSION)).not.toBeInTheDocument();
    expect(progress()).toBe(before); // looking grades nothing
    expect(wasPeeked("challenge:k-bell-challenge")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(getCardState("challenge:k-bell-challenge")).toMatchObject({
      reps: 0,
      lapses: 1,
      dueEpochDay: today() + 1,
    });
    expect(screen.getByText(/You looked at the answer first/)).toBeInTheDocument();
  });

  it("a draft written on the due day is this review's own work and comes back", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    first.unmount();
    now += DAY;
    const second = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0" } });
    reload(second, <Challenge source={bellChallenge} />);

    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 0");
    expect(screen.getByText("Your last version, kept in this browser.")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(getCardState("challenge:k-bell-challenge")).toMatchObject({ reps: 2, lapses: 0 });
  });

  it("a restored solution left on screen until the card is due is graded as assisted", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    reload(first, <Challenge source={bellChallenge} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 0 1");
    // The page stays open past the due day.
    now += DAY;
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(getCardState("challenge:k-bell-challenge")).toMatchObject({ reps: 0, lapses: 1 });
    expect(screen.getByText(/You looked at the answer first/)).toBeInTheDocument();
  });

  it("Reset to starter after that restore makes the solve the learner's own again", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    reload(first, <Challenge source={bellChallenge} />);
    now += DAY;
    fireEvent.click(screen.getByRole("button", { name: "Reset to starter" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(getCardState("challenge:k-bell-challenge")).toMatchObject({ reps: 2, lapses: 0 });
  });

  it("a draft kept in English opens in the Spanish lesson, and typing there does not lose it", () => {
    const spanish = JSON.stringify({
      ...JSON.parse(bellChallenge),
      prompt: "Prepara el estado de Bell Φ+ en 2 cúbits.",
      hint: "Entrelaza después de una Hadamard.",
    });
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    const second = reload(first, <Challenge source={spanish} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nX 1");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1\nX 0" } });
    reload(second, <Challenge source={bellChallenge} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nX 1\nX 0");
  });

  it("a draft kept for another starter or target is not opened", () => {
    const changed = JSON.stringify({ ...JSON.parse(bellChallenge), target: { program: "H 0\nCNOT 0 1\nX 0" } });
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    reload(first, <Challenge source={changed} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0");
  });

  it("Python typed while the grader runs is what is kept, not the older graded text", async () => {
    const py = JSON.stringify({
      id: "k-py",
      prompt: "Build the Bell state.",
      tier: "py",
      qubits: 2,
      target: { program: "H 0\nCNOT 0 1" },
      starter: "circuit = Circuit()",
    });
    let finish: (r: unknown) => void = () => {};
    (gradePy as jest.Mock).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const first = render(<Challenge source={py} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "circuit = Circuit().h(0).cnot(0, 1)" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    await act(async () => {}); // the grader module has loaded and is running
    const newer = "circuit = Circuit().h(0).cnot(0, 1)\n# and now\ncircuit.x(0)";
    fireEvent.change(screen.getByRole("textbox"), { target: { value: newer } });
    await act(async () => finish({ status: "solved", message: "ok" }));

    expect(JSON.parse(localStorage.getItem(keptKeys()[0])!)).toMatchObject({ code: newer, solved: false });
    reload(first, <Challenge source={py} />);
    expect(screen.getByRole("textbox")).toHaveValue(newer);
  });

  it("a write the browser refuses does not leave an older version to come back", () => {
    const first = render(<Challenge source={bellChallenge} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    const refuse = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    refuse.mockRestore();
    expect(keptKeys()).toEqual([]);
    // Same visit: the newer text is still what a remount opens on.
    const second = reload(first, <Challenge source={bellChallenge} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 0 1");
    // Storage works again: the next edit is stored, and replaces the memory copy.
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 0" } });
    reload(second, <Challenge source={bellChallenge} />);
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
    now += DAY;
    render(<DebugCircuitWidget source={bellDebug} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 1 0");
    expect(screen.getByText(/You solved this before/)).toBeInTheDocument();
  });

  it("a fix followed by a trailing space is not handed back on a due card; asking for it is a lapse", () => {
    const first = render(<DebugCircuitWidget source={bellDebug} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1 " } });
    first.unmount();
    now += DAY;

    render(<DebugCircuitWidget source={bellDebug} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 1 0");
    fireEvent.click(screen.getByRole("button", { name: "Show my last version" }));
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 0 1 ");
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(getCardState("debug:k-bell-debug")).toMatchObject({ reps: 0, lapses: 1 });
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
