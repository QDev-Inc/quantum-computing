/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { PredictWidget } from "@/components/quantum/predict-widget";
import { getCardState, gradeCard } from "@/lib/review-store";
import { cardIdFor } from "@/lib/challenge-review";
import { epochDay, newCard, schedule } from "@/lib/review-schedule";

// One qubit, so two options: a blind pick is right half the time.
const flip = JSON.stringify({
  id: "t-flip",
  prompt: "X on |0⟩. Which outcome is most likely?",
  program: "X 0",
  mode: "top-outcome",
  hint: "X swaps |0⟩ and |1⟩.",
});
// Three qubits, eight options: no confidence question.
const ghz = JSON.stringify({
  id: "t-ghz",
  prompt: "Which basis states can GHZ produce?",
  program: "H 0\nCNOT 0 1\nCNOT 1 2",
  mode: "nonzero-states",
});
const today = () => epochDay(Date.now());
const lock = () => fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));

const bellNonzero = JSON.stringify({
  id: "t-bell",
  prompt: "Which basis states can this Bell circuit produce?",
  program: "H 0\nCNOT 0 1",
  mode: "nonzero-states",
  hint: "Entanglement correlates the two qubits.",
});

describe("PredictWidget", () => {
  beforeEach(() => localStorage.clear());

  it("hides the simulated outcome until the learner commits", () => {
    render(<PredictWidget source={bellNonzero} />);
    expect(screen.queryByLabelText(/simulated outcome/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /lock in prediction/i })).toBeInTheDocument();
  });

  it("a correct nonzero-states prediction schedules the card as 'good'", () => {
    render(<PredictWidget source={bellNonzero} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "|11⟩" }));
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));

    expect(screen.getByLabelText(/simulated outcome/i)).toBeInTheDocument();
    expect(screen.getByText("Correct")).toBeInTheDocument(); // the header chip
    const card = getCardState(cardIdFor("predict", "t-bell"));
    expect(card).not.toBeNull();
    expect(card!.reps).toBe(1);
    expect(card!.lapses).toBe(0);
  });

  it("explains a correct prediction under the heading Why", () => {
    // A right answer used to get the verdict and no reason.
    render(<PredictWidget source={bellNonzero} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "|11⟩" }));
    expect(screen.queryByText(/Entanglement correlates/)).not.toBeInTheDocument();
    lock();
    const panel = screen.getByText(/Entanglement correlates/).closest("[data-explanation]")!;
    expect(panel).toHaveAttribute("data-explanation", "right");
    expect(panel).toHaveTextContent("Why");
    expect(panel.className).not.toContain("border-dashed");
  });

  it("explains a miss under the heading What happened, with a dashed rule", () => {
    render(<PredictWidget source={bellNonzero} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" }));
    lock();
    const panel = screen.getByText(/Entanglement correlates/).closest("[data-explanation]")!;
    expect(panel).toHaveAttribute("data-explanation", "wrong");
    expect(panel).toHaveTextContent("What happened");
    expect(panel.className).toContain("border-dashed");
  });

  it("shows no explanation panel for a prediction that has none", () => {
    render(<PredictWidget source={ghz} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|000⟩" }));
    lock();
    expect(document.querySelector("[data-explanation]")).toBeNull();
  });

  describe("Sure or Guessing", () => {
    it("is asked on a two-option prediction, and starts on Sure", () => {
      render(<PredictWidget source={flip} />);
      expect(screen.getByRole("group", { name: "How sure are you?" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Sure" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Guessing" })).toHaveAttribute("aria-pressed", "false");
    });

    it("is asked on a four-option prediction and not on an eight-option one", () => {
      const { unmount } = render(<PredictWidget source={bellNonzero} />);
      expect(screen.getByRole("button", { name: "Guessing" })).toBeInTheDocument();
      unmount();
      render(<PredictWidget source={ghz} />);
      expect(screen.queryByRole("button", { name: "Guessing" })).not.toBeInTheDocument();
    });

    it("a correct pick marked Sure is scheduled good", () => {
      render(<PredictWidget source={flip} />);
      fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
      lock();
      expect(getCardState(cardIdFor("predict", "t-flip"))).toEqual(
        schedule(newCard(today()), "good", today()),
      );
      expect(screen.queryByText(/marked this as a guess/)).not.toBeInTheDocument();
    });

    // Lock in the right answer to `flip`, Sure or Guessing, and return the card.
    const commitFlip = (guessing: boolean) => {
      const view = render(<PredictWidget source={flip} />);
      fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
      if (guessing) fireEvent.click(screen.getByRole("button", { name: "Guessing" }));
      lock();
      const card = getCardState(cardIdFor("predict", "t-flip"))!;
      const note = view.container.textContent ?? "";
      view.unmount();
      return { card, note };
    };

    it("a correct pick marked Guessing is scheduled as a guess, and the note says why", () => {
      render(<PredictWidget source={flip} />);
      fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
      fireEvent.click(screen.getByRole("button", { name: "Guessing" }));
      lock();
      const card = getCardState(cardIdFor("predict", "t-flip"))!;
      expect(card).toEqual(schedule(newCard(today()), "guess", today()));
      expect(card.lapses).toBe(0);
      expect(
        screen.getByText("You marked this as a guess, so this card will come back more often. Back tomorrow."),
      ).toBeInTheDocument();
      // Still the learner's solve.
      expect(localStorage.getItem("qc:predict:t-flip")).toBe("1");
    });

    // The first commit in a lesson is always a card's first review, where no
    // rating can come back sooner than tomorrow. A guess graded "hard" stored
    // the same due day AND the same six-day step after it as a sure answer,
    // while the note said the guess was why the card came back tomorrow.
    it("on a new card, Guessing keeps the card new where Sure moves it on", () => {
      const sure = commitFlip(false);
      localStorage.clear();
      const guess = commitFlip(true);
      // Tomorrow either way: one day is the shortest interval there is.
      expect(sure.card.dueEpochDay).toBe(today() + 1);
      expect(guess.card.dueEpochDay).toBe(today() + 1);
      // What differs is what tomorrow's correct answer earns.
      expect(sure.card.reps).toBe(1);
      expect(guess.card.reps).toBe(0);
      const nextSure = schedule(sure.card, "good", today() + 1);
      const nextGuess = schedule(guess.card, "good", today() + 1);
      expect(nextSure.dueEpochDay).toBe(today() + 7);
      expect(nextGuess.dueEpochDay).toBe(today() + 2);
      // And the note for a guess does not say the guess is why it is tomorrow.
      expect(guess.note).not.toMatch(/so this card comes back tomorrow/);
    });

    it("on a card at reps 1, Guessing is due sooner than Sure", () => {
      const DAY = 86_400_000;
      const seed = () => {
        localStorage.clear();
        // Learned yesterday, due today.
        gradeCard(cardIdFor("predict", "t-flip"), "good", Date.now() - DAY);
        expect(getCardState(cardIdFor("predict", "t-flip"))).toMatchObject({ reps: 1, dueEpochDay: today() });
      };
      seed();
      const sure = commitFlip(false);
      seed();
      const guess = commitFlip(true);
      expect(sure.card.dueEpochDay).toBe(today() + 6);
      expect(guess.card.dueEpochDay).toBe(today() + 3);
      expect(guess.card.dueEpochDay).toBeLessThan(sure.card.dueEpochDay);
    });

    it("a wrong pick marked Guessing is the same lapse as any miss", () => {
      render(<PredictWidget source={flip} />);
      fireEvent.click(screen.getByRole("button", { name: "|0⟩" }));
      fireEvent.click(screen.getByRole("button", { name: "Guessing" }));
      lock();
      expect(getCardState(cardIdFor("predict", "t-flip"))).toEqual(
        schedule(newCard(today()), "again", today()),
      );
      expect(screen.queryByText(/marked this as a guess/)).not.toBeInTheDocument();
    });

    it("locks with the answer", () => {
      render(<PredictWidget source={flip} />);
      fireEvent.click(screen.getByRole("button", { name: "|1⟩" }));
      lock();
      expect(screen.getByRole("button", { name: "Guessing" })).toBeDisabled();
    });
  });

  it("a wrong prediction is graded as an 'again' lapse", () => {
    render(<PredictWidget source={bellNonzero} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" })); // incomplete set
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));

    const card = getCardState(cardIdFor("predict", "t-bell"))!;
    expect(card.reps).toBe(0);
    expect(card.lapses).toBe(1);
    expect(screen.getByText("Not quite")).toBeInTheDocument(); // the header chip
  });

  // The uniform solved-once-ever flag: qc:predict:<id> uses the same set-once
  // "1" shape as qc:challenge:/qc:debug:, so solved-counting surfaces and the
  // sync snapshot see one shape across every Rep kind.
  it("a correct commit persists the qc:predict solved flag", () => {
    render(<PredictWidget source={bellNonzero} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "|11⟩" }));
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));
    expect(localStorage.getItem("qc:predict:t-bell")).toBe("1");
  });

  it("a wrong commit never writes the solved flag", () => {
    render(<PredictWidget source={bellNonzero} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" })); // incomplete set
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));
    expect(localStorage.getItem("qc:predict:t-bell")).toBeNull();
  });

  it("locks the selection after commit", () => {
    render(<PredictWidget source={bellNonzero} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "|11⟩" }));
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));
    expect(screen.getByRole("checkbox", { name: "|01⟩" })).toBeDisabled();
  });

  it("writes no card for a theta-bound (non-concrete) circuit", () => {
    const bad = JSON.stringify({ id: "t-bad", prompt: "p", program: "RY 0 theta", mode: "top-outcome" });
    render(<PredictWidget source={bad} />);
    expect(screen.getByText(/predict error/i)).toBeInTheDocument();
    expect(Object.keys(localStorage).some((k) => k.startsWith("qc:card:predict:"))).toBe(false);
  });

  it("caches its kind + raw fence source so /review can re-mount the live widget", () => {
    render(<PredictWidget source={bellNonzero} />);
    const content = JSON.parse(localStorage.getItem("qc:card-content:predict:t-bell")!);
    expect(content.kind).toBe("predict");
    expect(content.source).toBe(bellNonzero);
  });

  it("announces the verdict in a persistent status region and moves focus to it", () => {
    render(<PredictWidget source={bellNonzero} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "|11⟩" }));
    screen.getByRole("button", { name: /lock in prediction/i }).focus();
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));

    expect(document.activeElement).toHaveAttribute("role", "status");
    expect(document.activeElement!.textContent).toMatch(/correct prediction/i);
  });
});
