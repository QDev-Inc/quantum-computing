/**
 * @jest-environment jsdom
 *
 * Recall cards and the self-check quiz are reachable by role and name, like
 * the graded activities: each card is a group named by its heading and its
 * prompt, each quiz question a group named by the heading and its question,
 * and a quiz rating, once given, reads as pressed. Two cards in one chapter
 * (03-algorithms has two) are told apart by name, not by position.
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { Quiz } from "@/components/quantum/quiz";
import { ReviewCard } from "@/components/quantum/review-card";

const quiz = JSON.stringify({
  questions: [
    { id: "g-one", q: "What is a qubit?", a: "A two-level quantum system." },
    { id: "g-two", q: "What does H do?", a: "It makes a superposition." },
  ],
});
const card = (id: string, prompt: string) => JSON.stringify({ id, prompt, answer: "Because." });

beforeEach(() => localStorage.clear());

describe("recall cards", () => {
  it("are groups named by their heading and prompt, with an h3 heading", () => {
    render(
      <>
        <ReviewCard source={card("g-a", "Why does interference matter?")} />
        <ReviewCard source={card("g-b", "What is phase kickback?")} />
      </>,
    );
    const a = screen.getByRole("group", { name: "Recall Why does interference matter?" });
    const b = screen.getByRole("group", { name: "Recall What is phase kickback?" });
    expect(within(a).getByRole("heading", { level: 3, name: "Recall" })).toBeInTheDocument();
    fireEvent.click(within(b).getByRole("button", { name: "Show answer" }));
    expect(within(b).getByRole("button", { name: "Good" })).toBeInTheDocument();
    expect(within(a).queryByRole("button", { name: "Good" })).toBeNull();
  });
});

describe("the self-check quiz", () => {
  it("is a group under an h3, and each question a group named by its question", () => {
    render(<Quiz source={quiz} />);
    expect(screen.getByRole("group", { name: "Self-check" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Self-check" })).toBeInTheDocument();
    const second = screen.getByRole("group", { name: "Self-check What does H do?" });
    expect(within(second).getByRole("textbox", { name: "Your answer (optional) What does H do?" })).toBeInTheDocument();
    expect(within(second).getByRole("button", { name: "Show answer" })).toBeInTheDocument();
  });

  it("marks the rating given as pressed, and only that one", () => {
    render(<Quiz source={quiz} />);
    const first = screen.getByRole("group", { name: "Self-check What is a qubit?" });
    fireEvent.click(within(first).getByRole("button", { name: "Show answer" }));
    for (const r of ["Again", "Hard", "Good", "Easy"]) {
      expect(within(first).getByRole("button", { name: r })).toHaveAttribute("aria-pressed", "false");
    }
    fireEvent.click(within(first).getByRole("button", { name: "Good" }));
    expect(within(first).getByRole("button", { name: "Good" })).toHaveAttribute("aria-pressed", "true");
    expect(within(first).getByRole("button", { name: "Hard" })).toHaveAttribute("aria-pressed", "false");
    expect(within(first).getByRole("status")).toHaveTextContent(/next review/i);
  });
});
