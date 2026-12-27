/**
 * @jest-environment jsdom
 *
 * Recall cards and quizzes are reachable by role and name, like the graded
 * activities: each card is a group named by its heading and its prompt, each
 * quiz question a group named by the heading and its question. Two cards in
 * one chapter (03-algorithms has two) are told apart by name, not by position.
 */
import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";
import { Quiz } from "@/components/quantum/quiz";
import { ReviewCard } from "@/components/quantum/review-card";
import { cardSource, multi, pick, quizQuestion } from "../../_support/marked";

beforeEach(() => localStorage.clear());

it("a recall card is a group named by its heading and prompt, with an h3 heading", () => {
  render(
    <>
      <ReviewCard source={cardSource("g-a")} />
      <ReviewCard source={cardSource("g-b")} />
    </>,
  );
  const a = screen.getByRole("group", { name: "Recall Prompt g-a?" });
  const b = screen.getByRole("group", { name: "Recall Prompt g-b?" });
  expect(screen.getAllByRole("heading", { level: 3, name: "Recall" })).toHaveLength(2);
  pick(b, "Right one");
  expect(within(b).getByRole("status")).toHaveTextContent(/Why g-b\./);
  expect(within(a).getByRole("status")).toBeEmptyDOMElement();
});

it("a quiz question is a group named by its question, holding its own options and buttons", () => {
  render(<Quiz source={JSON.stringify({ questions: [quizQuestion("one"), quizQuestion("two", { check: multi })] })} />);
  const second = screen.getByRole("group", { name: "Quiz Question two?" });
  expect(within(second).getByRole("group", { name: "Select every one that is true" })).toBeInTheDocument();
  expect(within(second).getAllByRole("checkbox")).toHaveLength(3);
  expect(within(second).getByRole("button", { name: "Check answer" })).toBeInTheDocument();
  expect(within(second).getByRole("button", { name: "I don't know" })).toBeInTheDocument();
});
