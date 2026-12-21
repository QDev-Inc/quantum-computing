/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { DebugCircuitWidget } from "@/components/quantum/debug-circuit-widget";
import { markPeeked } from "@/lib/review-peek";

const bell = JSON.stringify({
  id: "t-debug-bell",
  prompt: "The Bell prep below never entangles the qubits. Fix it.",
  qubits: 2,
  broken: { program: "H 0\nCNOT 1 0" },
  target: { program: "H 0\nCNOT 0 1" },
  allowedGates: ["H", "X", "CNOT"],
  hint: "Which end of the CNOT is the control?",
});

describe("DebugCircuitWidget", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear(); // the reload-proof miss counter lives here
  });

  it("seeds the editor with the BROKEN circuit — the load-bearing difference", () => {
    render(<DebugCircuitWidget source={bell} />);
    expect(screen.getByRole("textbox")).toHaveValue("H 0\nCNOT 1 0");
  });

  it("shows an error for a malformed spec", () => {
    render(<DebugCircuitWidget source="{ nope" />);
    expect(screen.getByText(/debug error/i)).toBeInTheDocument();
  });

  it("surfaces an AUTHORING error when the broken circuit already solves the Rep", () => {
    const degenerate = JSON.stringify({
      id: "t-degenerate",
      prompt: "x",
      broken: { program: "H 0" },
      target: { program: "H 0" },
    });
    render(<DebugCircuitWidget source={degenerate} />);
    expect(screen.getByText(/nothing to fix/i)).toBeInTheDocument();
  });

  it("checking the untouched circuit says the bug hasn't changed — and does NOT create a card", () => {
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText(/haven't changed the bug/i)).toBeInTheDocument();
    expect(
      Object.keys(localStorage).some((k) => k.startsWith("qc:card:debug:"))
    ).toBe(false);
  });

  it("a correct fix solves, persists the flag, and creates a debug-namespaced card", () => {
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    expect(screen.getByText(/correct — your fix/i)).toBeInTheDocument();
    expect(localStorage.getItem("qc:debug:t-debug-bell")).toBe("1");
    const card = JSON.parse(localStorage.getItem("qc:card:debug:t-debug-bell")!);
    expect(card.reps).toBe(1);
    expect(card.difficulty).toBe(5); // clean first fix rates "good"
    expect(screen.getByText(/added to your review/i)).toBeInTheDocument();
  });

  it("checking the UNTOUCHED seed then fixing cleanly still rates 'good' — reproducing the symptom is not a miss", () => {
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.click(screen.getByRole("button", { name: /^check$/i })); // untouched seed
    expect(screen.getByText(/haven't changed the bug/i)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    const card = JSON.parse(localStorage.getItem("qc:card:debug:t-debug-bell")!);
    expect(card.difficulty).toBe(5); // "good", NOT the 5.3 a counted miss would give
  });

  it("an emptied editor is ungraded: no hint, no miss, and the next fix still rates 'good'", () => {
    render(<DebugCircuitWidget source={bell} />);
    const textbox = screen.getByRole("textbox");
    fireEvent.change(textbox, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(screen.getByText("Write at least one gate, one per line, as in H 0.")).toBeInTheDocument();
    expect(screen.queryByText(/which end of the cnot/i)).not.toBeInTheDocument();
    fireEvent.change(textbox, { target: { value: "H 0\nCX 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    const card = JSON.parse(localStorage.getItem("qc:card:debug:t-debug-bell")!);
    expect(card.difficulty).toBe(5);
  });

  it("shows the DSL syntax under the editor and describes the editor with it", () => {
    render(<DebugCircuitWidget source={bell} />);
    const textbox = screen.getByRole("textbox");
    const syntax = screen.getByText(/^One gate per line, qubits numbered from 0/);
    expect(textbox.getAttribute("aria-describedby")).toBe(syntax.id);
    expect(textbox).toHaveAttribute("placeholder", "Type a gate, for example H 0");
    expect(textbox).toHaveAttribute("autocapitalize", "off");
  });

  it("a clean fix after the answer was shown on /review is graded 'again' and says why", () => {
    markPeeked("debug:t-debug-bell");
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    const card = JSON.parse(localStorage.getItem("qc:card:debug:t-debug-bell")!);
    expect(card).toMatchObject({ reps: 0, lapses: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("the miss counter survives a remount (reload-laundering the 'hard' rating is closed)", () => {
    const first = render(<DebugCircuitWidget source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } }); // genuine miss
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    first.unmount(); // "reload"
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    const card = JSON.parse(localStorage.getItem("qc:card:debug:t-debug-bell")!);
    expect(card.difficulty).toBeCloseTo(5.3); // the pre-reload miss still counts
  });

  it("editing the code clears a stale verdict — 'haven't changed the bug' must not describe old code", () => {
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(screen.getByText(/haven't changed the bug/i)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    expect(screen.queryByText(/haven't changed the bug/i)).not.toBeInTheDocument();
  });

  it("a genuine miss marks the check as tried; reproducing the symptom does not", () => {
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.click(screen.getByRole("button", { name: /^check$/i })); // the untouched seed
    expect(localStorage.getItem("ql-tried:anon")).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(localStorage.getItem("ql-tried:anon")).toBe('["debug:t-debug-bell"]');
    expect(localStorage.getItem("qc:card:debug:t-debug-bell")).toBeNull();
  });

  it("a genuine miss never writes the solved flag", () => {
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nX 1" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(localStorage.getItem("qc:debug:t-debug-bell")).toBeNull();
  });

  it("a fix after a genuine miss rates 'hard'", () => {
    render(<DebugCircuitWidget source={bell} />);
    const textbox = screen.getByRole("textbox");
    fireEvent.change(textbox, { target: { value: "H 0\nX 1" } }); // changed, still wrong
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    fireEvent.change(textbox, { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    const card = JSON.parse(localStorage.getItem("qc:card:debug:t-debug-bell")!);
    expect(card.difficulty).toBeCloseTo(5.3); // "hard" nudges difficulty up
  });

  it("re-solving in the same session does not advance the schedule", () => {
    render(<DebugCircuitWidget source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    const check = screen.getByRole("button", { name: /check/i });
    fireEvent.click(check);
    fireEvent.click(check);
    const card = JSON.parse(localStorage.getItem("qc:card:debug:t-debug-bell")!);
    expect(card.reps).toBe(1);
  });

  it("reset restores the broken circuit, clears the verdict, and announces the restore", () => {
    render(<DebugCircuitWidget source={bell} />);
    const textbox = screen.getByRole("textbox");
    fireEvent.change(textbox, { target: { value: "FLIP 0" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(screen.getByText(/your circuit:/i)).toBeInTheDocument(); // parse error verdict
    fireEvent.click(screen.getByRole("button", { name: /reset to the broken circuit/i }));
    expect(textbox).toHaveValue("H 0\nCNOT 1 0");
    expect(screen.queryByText(/your circuit:/i)).not.toBeInTheDocument();
    // The restore swaps INTO the persistent status region so SRs announce it
    // (unmounting a role=status region is never announced).
    expect(screen.getByText(/editor restored to the original broken circuit/i)).toBeInTheDocument();
  });

  it("on /review, Reset after a solve cannot un-complete the Fixed badge under the Reviewed note", () => {
    render(<DebugCircuitWidget source={bell} surface="review" />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(screen.getByText("Fixed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /reset to the broken circuit/i }));
    // The session solve is sticky: badge stays consistent with the schedule note.
    expect(screen.getByText("Fixed")).toBeInTheDocument();
  });

  it("caches kind 'debug' + raw fence source so /review can re-mount the live widget", () => {
    render(<DebugCircuitWidget source={bell} />);
    const content = JSON.parse(
      localStorage.getItem("qc:card-content:debug:t-debug-bell")!
    );
    expect(content.kind).toBe("debug");
    expect(content.source).toBe(bell);
    expect(content.answer).toMatch(/H 0; CNOT 0 1/);
  });

  it("suppresses the persistent Fixed badge on the review surface", () => {
    const first = render(<DebugCircuitWidget source={bell} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "H 0\nCNOT 0 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));
    first.unmount();
    const lesson = render(<DebugCircuitWidget source={bell} />);
    expect(screen.getByText("Fixed")).toBeInTheDocument();
    lesson.unmount();
    render(<DebugCircuitWidget source={bell} surface="review" />);
    expect(screen.queryByText("Fixed")).not.toBeInTheDocument();
  });
});

const tiered = JSON.stringify({
  id: "t-debug-tiers",
  prompt: "The Bell prep below never entangles the qubits. Fix it.",
  qubits: 2,
  broken: { program: "H 0\nCNOT 1 0" },
  target: { program: "H 0\nCNOT 0 1" },
  allowedGates: ["H", "X", "CNOT"],
  hints: ["Which qubit does the second gate read?", "Swap the CNOT's qubits: CNOT 0 1."],
});

describe("DebugCircuitWidget: what a miss shows", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  const check = (code?: string) => {
    if (code !== undefined) fireEvent.change(screen.getByRole("textbox"), { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
  };
  const compare = () => document.querySelector("[data-state-compare]");

  it("a Check of the unchanged bug shows its state beside the target and spends no hint", () => {
    render(<DebugCircuitWidget source={tiered} />);
    check();
    expect(screen.getByText(/haven't changed the bug yet/i)).toBeInTheDocument();
    expect(compare()!.querySelector('[data-state="learner"]')).toHaveTextContent("0.71|00⟩ + 0.71|10⟩");
    expect(compare()!.querySelector('[data-state="target"]')).toHaveTextContent("0.71|00⟩ + 0.71|11⟩");
    expect(screen.queryByText(/second gate read/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show the next step" })).not.toBeInTheDocument();
  });

  it("gives the nudge on the first changed miss and the recipe on the second", () => {
    render(<DebugCircuitWidget source={tiered} />);
    check(); // unchanged: not counted
    check("X 0\nCNOT 0 1");
    expect(screen.getByText(/second gate read/i)).toBeInTheDocument();
    expect(screen.queryByText(/Swap the CNOT's qubits/)).not.toBeInTheDocument();
    check("X 1\nCNOT 0 1");
    expect(screen.getByText(/Swap the CNOT's qubits/)).toBeInTheDocument();
  });

  it('"Show the next step" gives the recipe after one miss, and Reset clears the comparison', () => {
    render(<DebugCircuitWidget source={tiered} />);
    check("X 0\nCNOT 0 1");
    fireEvent.click(screen.getByRole("button", { name: "Show the next step" }));
    expect(screen.getByText(/Swap the CNOT's qubits/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    expect(compare()).toBeNull();
  });

  it("a single hint still shows on the first changed miss", () => {
    render(<DebugCircuitWidget source={bell} />);
    check("X 0\nCNOT 0 1");
    expect(screen.getByText(/which end of the cnot/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show the next step" })).not.toBeInTheDocument();
  });

  it('"Show the next step" moves focus to the recipe, never to <body>', () => {
    render(<DebugCircuitWidget source={tiered} />);
    check("X 0\nCNOT 0 1");
    const ask = screen.getByRole("button", { name: "Show the next step" });
    ask.focus();
    fireEvent.click(ask);
    expect(document.activeElement).toBe(document.querySelector("[data-hint-recipe]"));
  });
});

describe("DebugCircuitWidget: the recipe on /review is a shown answer", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  const check = (code: string) => {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
  };
  const stored = () => JSON.parse(localStorage.getItem("qc:card:debug:t-debug-tiers")!);

  it("a fix after asking for the recipe is graded 'again' and says why", () => {
    render(<DebugCircuitWidget source={tiered} surface="review" />);
    check("X 0\nCNOT 0 1");
    fireEvent.click(screen.getByRole("button", { name: "Show the next step" }));
    check("H 0\nCNOT 0 1");
    expect(stored()).toMatchObject({ reps: 0, lapses: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("so is a fix after the second changed miss showed it", () => {
    render(<DebugCircuitWidget source={tiered} surface="review" />);
    check("X 0\nCNOT 0 1");
    check("X 1\nCNOT 0 1");
    check("H 0\nCNOT 0 1");
    expect(stored()).toMatchObject({ reps: 0, lapses: 1 });
  });

  it("a fix after the nudge alone is not", () => {
    render(<DebugCircuitWidget source={tiered} surface="review" />);
    check("X 0\nCNOT 0 1");
    check("H 0\nCNOT 0 1");
    expect(stored()).toMatchObject({ lapses: 0 });
  });

  it("in a lesson the recipe is teaching: the fix after it is not a lapse", () => {
    render(<DebugCircuitWidget source={tiered} />);
    check("X 0\nCNOT 0 1");
    fireEvent.click(screen.getByRole("button", { name: "Show the next step" }));
    check("H 0\nCNOT 0 1");
    expect(stored()).toMatchObject({ lapses: 0 });
  });
});
