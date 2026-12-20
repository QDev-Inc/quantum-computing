/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { Challenge } from "@/components/quantum/challenge";
import { markPeeked } from "@/lib/review-peek";

const bell = JSON.stringify({
  id: "bell-widget-1",
  prompt: "Prepare the Bell state Φ+ on 2 qubits.",
  qubits: 2,
  target: { program: "H 0\nCNOT 0 1" },
  starter: "H 0",
  allowedGates: ["H", "X", "CNOT"],
  hint: "Entangle after a Hadamard.",
});

describe("Challenge", () => {
  beforeEach(() => localStorage.clear());

  it("renders the prompt", () => {
    render(<Challenge source={bell} />);
    expect(screen.getByText(/Prepare the Bell state/)).toBeInTheDocument();
  });

  it("shows an error for a malformed challenge", () => {
    render(<Challenge source="{ not json" />);
    expect(screen.getByText(/challenge error/i)).toBeInTheDocument();
  });

  it("seeds the editor with the starter code", () => {
    render(<Challenge source={bell} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0");
  });

  it("marks a correct solution solved and persists progress", () => {
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
    expect(
      Object.keys(localStorage).some((k) => k.startsWith("qc:challenge:"))
    ).toBe(true);
  });

  it("surfaces the hint when the answer is wrong", () => {
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText(/entangle after a hadamard/i)).toBeInTheDocument();
  });

  it("a wrong attempt never writes the solved flag", () => {
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(localStorage.getItem("qc:challenge:bell-widget-1")).toBeNull();
  });

  it("a graded wrong answer marks the check as tried and writes no schedule record", () => {
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(localStorage.getItem("ql-tried:anon")).toBe('["challenge:bell-widget-1"]');
    expect(localStorage.getItem("qc:card:challenge:bell-widget-1")).toBeNull();
  });

  it("an answer that could not be checked is not a try", () => {
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "NOPE 0" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(localStorage.getItem("ql-tried:anon")).toBeNull();
  });

  // The grade -> CardState adapter: a solved challenge becomes a review card.
  const challengeCardKey = () =>
    Object.keys(localStorage).find((k) => k.startsWith("qc:card:challenge:"));

  it("a clean first solve creates a spaced-repetition card graded 'good'", () => {
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));

    const key = challengeCardKey();
    expect(key).toBeDefined();
    const card = JSON.parse(localStorage.getItem(key!)!);
    expect(card.reps).toBe(1);
    expect(card.difficulty).toBe(5); // "good" leaves difficulty unchanged
    expect(screen.getByText(/added to your review/i)).toBeInTheDocument();
  });

  // The first "Your turn" in 00-prereqs opens on an empty editor. Pressing
  // Check there is not an answer: it used to show the hint (for a one-gate
  // challenge, the answer itself) and count a miss, so the first real solve
  // was scheduled "hard".
  it("an empty Check is ungraded: no hint, no miss, and the next solve is 'good'", () => {
    const empty = JSON.stringify({
      id: "flip-empty-1",
      prompt: "Prepare |1⟩ starting from |0⟩.",
      qubits: 1,
      target: { program: "X 0" },
      allowedGates: ["X"],
      hint: "A single X turns (1, 0) into (0, 1).",
    });
    render(<Challenge source={empty} />);
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText("Write at least one gate, one per line, as in H 0.")).toBeInTheDocument();
    expect(screen.getByText("Could not check")).toBeInTheDocument();
    expect(screen.queryByText(/single X turns/)).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "X q0" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    const card = JSON.parse(localStorage.getItem("qc:card:challenge:flip-empty-1")!);
    expect(card.difficulty).toBe(5); // "good": the empty Check was not a miss
  });

  it("shows the DSL syntax under the editor, describes the editor with it, and sets a placeholder", () => {
    render(<Challenge source={bell} />);
    const textbox = screen.getByRole("textbox");
    expect(textbox).toHaveAttribute("placeholder", "Type a gate, for example H 0");
    const syntax = screen.getByText(/^One gate per line, qubits numbered from 0/);
    expect(syntax).toHaveTextContent("CNOT 0 1 (control, then target)");
    expect(textbox.getAttribute("aria-describedby")!.split(" ")).toContain(syntax.id);
  });

  it("the py tier shows no DSL syntax line or placeholder", () => {
    const py = JSON.stringify({
      id: "py-syntax-1",
      prompt: "Build |+>.",
      tier: "py",
      qubits: 1,
      target: { program: "H 0" },
      starter: "from braket.circuits import Circuit\ncircuit = Circuit()",
    });
    render(<Challenge source={py} />);
    expect(screen.queryByText(/One gate per line/)).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).not.toHaveAttribute("placeholder");
  });

  it("a clean solve after the answer was shown on /review is graded 'again' and says why", () => {
    // The mark is stored, so it reaches the lesson surface too.
    markPeeked("challenge:bell-widget-1");
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    const card = JSON.parse(localStorage.getItem("qc:card:challenge:bell-widget-1")!);
    expect(card).toMatchObject({ reps: 0, lapses: 1, stability: 1 });
    expect(
      screen.getByText("You looked at the answer first, so this card comes back tomorrow.")
    ).toBeInTheDocument();
  });

  it("a solve after a wrong attempt is graded 'hard'", () => {
    render(<Challenge source={bell} />);
    const textbox = screen.getByRole("textbox");
    fireEvent.change(textbox, { target: { value: "H 0" } }); // valid but wrong
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    fireEvent.change(textbox, { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));

    const card = JSON.parse(localStorage.getItem(challengeCardKey()!)!);
    expect(card.reps).toBe(1);
    expect(card.difficulty).toBeCloseTo(5.3); // "hard" nudges difficulty up by 0.3
  });

  it("re-solving in the same session does not advance the schedule", () => {
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    const check = screen.getByRole("button", { name: /check/i });
    fireEvent.click(check);
    fireEvent.click(check); // solve again immediately — the card is not due yet

    const card = JSON.parse(localStorage.getItem(challengeCardKey()!)!);
    expect(card.reps).toBe(1); // unchanged, not double-counted
  });

  it("a configuration error does not create a card", () => {
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Z 0" } }); // disallowed gate
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(challengeCardKey()).toBeUndefined();
  });

  it("suppresses the persistent solved-once-ever badge on the review surface", () => {
    const first = render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    first.unmount(); // qc:challenge:<id> = "1" is now persisted
    // A fresh LESSON mount shows the persistent badge...
    const lesson = render(<Challenge source={bell} />);
    expect(screen.getByText("Solved")).toBeInTheDocument();
    lesson.unmount();
    // ...but a fresh REVIEW mount must not claim the re-attempt is already done.
    render(<Challenge source={bell} surface="review" />);
    expect(screen.queryByText("Solved")).not.toBeInTheDocument();
  });

  it("caches its kind + raw fence source so /review can re-mount the live widget", () => {
    render(<Challenge source={bell} />);
    const key = Object.keys(localStorage).find((k) =>
      k.startsWith("qc:card-content:challenge:")
    );
    expect(key).toBeDefined();
    const content = JSON.parse(localStorage.getItem(key!)!);
    expect(content.kind).toBe("challenge");
    expect(content.source).toBe(bell);
  });

  it("captures the shortest solution and shows it, keeping the personal best", () => {
    const { unmount } = render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText(/solved in 2 gates — your best/i)).toBeInTheDocument();
    const key = Object.keys(localStorage).find((k) => k.startsWith("qc:measure:challenge:"));
    expect(JSON.parse(localStorage.getItem(key!)!)).toEqual({ gates: 2 });
    unmount();

    // A later, longer solve does not raise the recorded best and says so.
    render(<Challenge source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1\nX 1\nX 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText(/solved in 4 gates — your best is 2/i)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(key!)!)).toEqual({ gates: 2 }); // unchanged
  });

  // Every readout below the editor describes the code that was GRADED. The
  // moment the learner types, that code no longer exists, so a surviving
  // verdict/caption is a false claim about a circuit the grader never saw.
  // (The convention debug-circuit and bloch-target already document.)
  it("clears the stale verdict and gate-count caption when the learner edits", () => {
    render(<Challenge source={bell} />);
    const textbox = screen.getByRole("textbox");
    fireEvent.change(textbox, { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
    expect(screen.getByText(/solved in 2 gates/i)).toBeInTheDocument();

    fireEvent.change(textbox, { target: { value: "H 0\nCNOT 0 1\nX 1" } });
    expect(screen.queryByText(/correct/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/solved in 2 gates/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/added to your review/i)).not.toBeInTheDocument();
  });

  it("keeps the solved-once-ever badge across an edit (it is set-once by design)", () => {
    render(<Challenge source={bell} />);
    const textbox = screen.getByRole("textbox");
    fireEvent.change(textbox, { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    fireEvent.change(textbox, { target: { value: "H 0" } });
    expect(screen.getByText("Solved")).toBeInTheDocument();
  });

  // The card must show exactly ONE coherent verdict per Check. Neither banner
  // depended on the current status, so a follow-up miss rendered "Not quite"
  // directly above "Added to your review" and "Solved in 2 gates" — the widget's
  // own copy ("Can you match it?") invites exactly that follow-up attempt.
  it("retires the solve banners when a later attempt is wrong", () => {
    render(<Challenge source={bell} />);
    const textbox = screen.getByRole("textbox");
    const check = screen.getByRole("button", { name: /check/i });
    fireEvent.change(textbox, { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(check);
    expect(screen.getByText(/added to your review/i)).toBeInTheDocument();
    expect(screen.getByText(/solved in 2 gates/i)).toBeInTheDocument();

    // Re-Check a wrong circuit. fireEvent.change already clears on edit, so
    // drive apply() directly by clicking Check on the changed value.
    fireEvent.change(textbox, { target: { value: "H 0" } });
    fireEvent.click(check);
    expect(screen.getByText(/entangle after a hadamard/i)).toBeInTheDocument();
    expect(screen.queryByText(/added to your review/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/solved in/i)).not.toBeInTheDocument();
  });

  // spellCheck alone does not disable iOS/Android auto-capitalization,
  // autocorrect, or smart quotes — and this same textarea takes free-form
  // Braket Python on the py tier, where `From braket...` or a curly quote comes
  // back as "Your code raised: invalid syntax", blaming the learner's keyboard.
  // Monaco (the repo's other Python input) sets all four explicitly.
  it("suppresses mobile input assists on the editor (all four attributes)", () => {
    render(<Challenge source={bell} />);
    const textbox = screen.getByRole("textbox");
    expect(textbox).toHaveAttribute("spellcheck", "false");
    expect(textbox).toHaveAttribute("autocapitalize", "off");
    expect(textbox).toHaveAttribute("autocorrect", "off");
    expect(textbox).toHaveAttribute("autocomplete", "off");
  });

  // The gate whitelist is a HARD submission constraint (gradeTs returns an
  // error verdict, not a wrong answer), so a screen-reader user must not have to
  // discover it by submitting and failing.
  it("describes the editor with the prompt and the enforced gate restriction", () => {
    render(<Challenge source={bell} />);
    const textbox = screen.getByRole("textbox");
    const ids = textbox.getAttribute("aria-describedby")!.split(" ");
    expect(ids.length).toBeGreaterThanOrEqual(2);
    const described = ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    expect(described).toMatch(/Prepare the Bell state/);
    expect(described).toMatch(/Allowed gates/);
    // No dangling ids — an unresolvable target reads as an empty description.
    for (const id of ids) expect(document.getElementById(id)).not.toBeNull();
  });

  it("omits the gate-restriction description when the challenge has no whitelist", () => {
    const noGates = JSON.stringify({
      id: "no-gates-1",
      prompt: "Prepare anything.",
      qubits: 1,
      target: { program: "H 0" },
      starter: "",
    });
    render(<Challenge source={noGates} />);
    const ids = screen.getByRole("textbox").getAttribute("aria-describedby")!.split(" ");
    for (const id of ids) expect(document.getElementById(id)).not.toBeNull();
  });

  // A disabled control is not focusable, so the browser blurs it and focus falls
  // to <body> for the whole multi-second Pyodide boot with nothing to restore
  // it. aria-busy carries the state without destroying the keyboard position.
  it("keeps Check focusable rather than disabling it", () => {
    render(<Challenge source={bell} />);
    const check = screen.getByRole("button", { name: /check/i });
    expect(check).not.toBeDisabled();
    expect(check).toHaveAttribute("aria-busy", "false");
  });

  // persist={false} is the /e2e-fixtures contract: grading works end to end,
  // but NOTHING touches localStorage — no card content on mount, no FSRS card
  // or solved flag on solve. Without it, anyone visiting or solving a fixture
  // would mint phantom qc:* keys that the additive cross-device sync then
  // replicates to every device forever (there is no card deletion).
  it("persist={false}: grades normally but writes zero qc:* keys on mount or solve", () => {
    render(<Challenge source={bell} persist={false} />);
    expect(Object.keys(localStorage)).toHaveLength(0); // no card-content on mount
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText(/correct/i)).toBeInTheDocument(); // grading still works
    expect(Object.keys(localStorage)).toHaveLength(0); // no card, flag, or content
    expect(screen.queryByText(/added to your review/i)).not.toBeInTheDocument();
  });
});

const tiered = JSON.stringify({
  id: "bell-tiers-1",
  prompt: "Prepare the Bell state Φ+ on 2 qubits.",
  qubits: 2,
  target: { program: "H 0\nCNOT 0 1" },
  starter: "H 0",
  allowedGates: ["H", "X", "CNOT"],
  hints: ["Compare the bars: which qubit follows the other?", "H on qubit 0, then CNOT 0 1."],
});

describe("Challenge: what a miss shows", () => {
  beforeEach(() => localStorage.clear());

  const check = (code: string) => {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
  };
  const compare = () => document.querySelector("[data-state-compare]");

  it("draws the learner's state beside the target", () => {
    render(<Challenge source={tiered} />);
    expect(compare()).toBeNull();
    check("H 0\nCNOT 1 0");
    const group = screen.getByRole("group", { name: /your state and the target/i });
    expect(group.querySelector('[data-state="learner"]')).toHaveTextContent("Your circuit");
    expect(group.querySelector('[data-state="target"]')).toHaveTextContent("Target");
    // H 0 / CNOT 1 0 leaves qubit 1 at 0: an even split with no |11⟩.
    expect(group.querySelector('[data-state="learner"]')).toHaveTextContent("0.71|00⟩ + 0.71|10⟩");
    expect(group.querySelector('[data-state="target"]')).toHaveTextContent("0.71|00⟩ + 0.71|11⟩");
  });

  it("two different misses show two different states", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    const first = compare()!.querySelector('[data-state="learner"]')!.textContent;
    check("X 0\nCNOT 0 1");
    expect(compare()!.querySelector('[data-state="learner"]')!.textContent).not.toBe(first);
  });

  it("the comparison goes when the code changes, and never shows on a solve or an ungraded Check", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    expect(compare()).not.toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0" } });
    expect(compare()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(compare()).toBeNull(); // a parse error is not a state
    check("H 0\nCNOT 0 1");
    expect(compare()).toBeNull();
  });

  it("gives the nudge on the first miss and the recipe on the second", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    expect(screen.getByText(/which qubit follows the other/i)).toBeInTheDocument();
    expect(screen.queryByText(/then CNOT 0 1/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show the next step" })).toBeInTheDocument();

    check("X 0\nCNOT 0 1");
    expect(screen.getByText(/which qubit follows the other/i)).toBeInTheDocument();
    expect(screen.getByText(/then CNOT 0 1/)).toBeInTheDocument();
    expect(screen.getByText("Next step")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show the next step" })).not.toBeInTheDocument();
  });

  it('"Show the next step" gives the recipe after one miss', () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    fireEvent.click(screen.getByRole("button", { name: "Show the next step" }));
    expect(screen.getByText(/then CNOT 0 1/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show the next step" })).not.toBeInTheDocument();
  });

  it("an ungraded Check does not count toward the recipe", () => {
    render(<Challenge source={tiered} />);
    check("");
    check("nope 0");
    check("H 0\nCNOT 1 0");
    expect(screen.queryByText(/then CNOT 0 1/)).not.toBeInTheDocument();
  });

  it("a solve starts the tiers over", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    check("X 0");
    expect(screen.getByText(/then CNOT 0 1/)).toBeInTheDocument();
    check("H 0\nCNOT 0 1");
    check("X 0");
    expect(screen.queryByText(/then CNOT 0 1/)).not.toBeInTheDocument();
  });

  it("a single hint still shows on the first miss, with no second step to ask for", () => {
    render(<Challenge source={bell} />);
    check("H 0\nCNOT 1 0");
    expect(screen.getByText(/entangle after a hadamard/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show the next step" })).not.toBeInTheDocument();
    expect(compare()).not.toBeNull();
  });

  it('"Show the next step" moves focus to the recipe, never to <body>', () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    const ask = screen.getByRole("button", { name: "Show the next step" });
    ask.focus();
    fireEvent.click(ask);
    const recipe = document.querySelector<HTMLElement>("[data-hint-recipe]")!;
    expect(recipe).toHaveAttribute("tabindex", "-1");
    expect(document.activeElement).toBe(recipe);
  });

  it("a recipe shown by a second miss leaves focus on Check", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    const button = screen.getByRole("button", { name: /^check$/i });
    button.focus();
    check("X 0\nCNOT 0 1");
    expect(document.querySelector("[data-hint-recipe]")).not.toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("a recipe asked for earlier does not take focus again on a later miss", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    fireEvent.click(screen.getByRole("button", { name: "Show the next step" }));
    const button = screen.getByRole("button", { name: /^check$/i });
    button.focus();
    check("nope 0"); // an ungraded Check takes the recipe away
    expect(document.querySelector("[data-hint-recipe]")).toBeNull();
    check("X 0\nCNOT 0 1"); // and the next miss brings it back
    expect(document.querySelector("[data-hint-recipe]")).not.toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("names each panel as a group, so the two pairs of copy buttons can be told apart", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    const mine = screen.getByRole("group", { name: "Your circuit" });
    const target = screen.getByRole("group", { name: "Target" });
    expect(mine).toHaveAttribute("data-state", "learner");
    expect(target).toHaveAttribute("data-state", "target");
    for (const panel of [mine, target]) {
      expect(panel.querySelectorAll("button")).toHaveLength(2);
    }
  });

  it("says so when the two states print alike, and shows where they part", () => {
    const rotation = JSON.stringify({
      id: "ry-close-1",
      prompt: "Encode the point.",
      qubits: 2,
      target: { program: "RY 0 2.0944\nCNOT 0 1" },
      starter: "",
    });
    render(<Challenge source={rotation} />);
    check("RY 0 2.094\nCNOT 0 1");
    expect(screen.getByText("Not quite")).toBeInTheDocument();
    const mine = compare()!.querySelector('[data-state="learner"]')!;
    const target = compare()!.querySelector('[data-state="target"]')!;
    // The case this line exists for: both panels read exactly the same.
    expect(mine.textContent!.replace("Your circuit", "")).toBe(target.textContent!.replace("Target", ""));
    const close = compare()!.querySelector("[data-compare-close]")!;
    expect(close).toHaveTextContent("Close");
    expect(close).toHaveTextContent("The difference is smaller than the figures shown.");
    expect(close).toHaveTextContent(/At \|(00|11)⟩: yours -?\d\.\d+, target -?\d\.\d+\./);
  });

  it("adds no such line when the panels already differ", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    expect(compare()!.querySelector("[data-compare-close]")).toBeNull();
  });
});

describe("Challenge: the recipe on /review is a shown answer", () => {
  beforeEach(() => localStorage.clear());

  const check = (code: string) => {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
  };
  const stored = () => JSON.parse(localStorage.getItem("qc:card:challenge:bell-tiers-1")!);

  it("a solve after asking for the recipe is graded 'again'", () => {
    render(<Challenge source={tiered} surface="review" />);
    check("H 0\nCNOT 1 0");
    fireEvent.click(screen.getByRole("button", { name: "Show the next step" }));
    check("H 0\nCNOT 0 1");
    expect(stored()).toMatchObject({ reps: 0, lapses: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("so is a solve after the second miss showed it", () => {
    render(<Challenge source={tiered} surface="review" />);
    check("H 0\nCNOT 1 0");
    check("X 0\nCNOT 0 1");
    check("H 0\nCNOT 0 1");
    expect(stored()).toMatchObject({ reps: 0, lapses: 1 });
  });

  it("a solve after the nudge alone is graded 'hard', as a miss always was", () => {
    render(<Challenge source={tiered} surface="review" />);
    check("H 0\nCNOT 1 0");
    check("H 0\nCNOT 0 1");
    expect(stored()).toMatchObject({ reps: 1, lapses: 0 });
  });

  it("in a lesson the recipe is teaching: the solve after it is graded 'hard'", () => {
    render(<Challenge source={tiered} />);
    check("H 0\nCNOT 1 0");
    fireEvent.click(screen.getByRole("button", { name: "Show the next step" }));
    check("H 0\nCNOT 0 1");
    expect(stored()).toMatchObject({ reps: 1, lapses: 0 });
    expect(screen.queryByText(/you looked at the answer first/i)).not.toBeInTheDocument();
  });
});
