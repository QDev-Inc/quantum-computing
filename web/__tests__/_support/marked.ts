/**
 * Marked questions for the suites that answer them: one of each form, and the
 * presses a learner makes. Not a suite (jest ignores _support).
 */
import { fireEvent, within } from "@testing-library/react";

export const choice = {
  type: "choice",
  options: [
    { text: "Right one", correct: true },
    { text: "Wrong one", why: "Because it is the wrong one." },
    { text: "Other wrong", why: "Because it is the other one." },
  ],
};
export const multi = {
  type: "multi",
  options: [
    { text: "True A", correct: true },
    { text: "True B", correct: true },
    { text: "False C", why: "C never holds." },
  ],
};
export const number = {
  type: "number",
  fields: [
    { label: "P(0)", answer: 0.5, tolerance: 0.005 },
    { label: "Shots", answer: 100 },
  ],
  misses: [{ values: [0.25, 100], why: "That is the amplitude squared twice." }],
};

export const cardSource = (id: string, over: object = {}) =>
  JSON.stringify({ id, prompt: `Prompt ${id}?`, answer: `Why ${id}.`, check: choice, ...over });

export const quizQuestion = (id: string, over: object = {}) => ({
  id,
  q: `Question ${id}?`,
  a: `Why ${id}.`,
  check: choice,
  review: "00-prereqs#the-born-rule",
  ...over,
});

/** What /review reads: a due recall card's content, as a lesson caches it. */
export const recallContent = (id: string, over: object = {}, lang = "en") => ({
  prompt: `Prompt ${id}?`,
  answer: `Why ${id}.`,
  kind: "recall",
  source: JSON.stringify({ lang, check: choice }),
  ...over,
});

/** Pick by option text and press Check answer. */
export function pick(scope: HTMLElement, ...options: string[]) {
  for (const text of options) {
    const el = within(scope)
      .getAllByText(text)
      .map((n) => n.closest("button"))
      .find((b) => b !== null)!;
    fireEvent.click(el);
  }
  fireEvent.click(within(scope).getByRole("button", { name: "Check answer" }));
}
export const dontKnow = (scope: HTMLElement) =>
  fireEvent.click(within(scope).getByRole("button", { name: "I don't know" }));
