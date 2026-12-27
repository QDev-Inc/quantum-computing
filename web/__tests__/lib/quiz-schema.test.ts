import { parseQuiz, quizCardId } from "@/lib/quiz-schema";

describe("quizCardId", () => {
  it("prefixes the author id so it cannot collide with a bare qcard id", () => {
    expect(quizCardId("prereq-born-rule-sentence")).toBe(
      "quiz:prereq-born-rule-sentence",
    );
  });
});

// The rules of a check itself are in answer-check.test.ts.
const check = {
  type: "choice",
  options: [{ text: "One", correct: true }, { text: "Two", why: "No." }, { text: "Three", why: "No." }],
};
const review = "00-prereqs#the-born-rule";

describe("parseQuiz", () => {
  const ok = {
    questions: [
      {
        id: "a",
        q: "Question A?",
        a: "Answer A.",
        check,
        review,
        hint: "A nudge.",
      },
      { id: "b", q: "Question B?", a: "Answer B.", check, review },
    ],
  };

  it("accepts a well-formed multi-question fence", () => {
    const parsed = parseQuiz(JSON.stringify(ok));
    expect(parsed.error).toBeUndefined();
    expect(parsed.questions).toHaveLength(2);
    expect(parsed.questions[0].id).toBe("a");
    expect(parsed.questions[0].hint).toBe("A nudge.");
    expect(parsed.questions[1].hint).toBeUndefined();
  });

  it("requires a non-empty string id on every question", () => {
    expect(
      parseQuiz(
        JSON.stringify({ questions: [{ id: "  ", q: "q", a: "a" }] }),
      ).error,
    ).toMatch(/non-empty string "id"/);
    expect(
      parseQuiz(JSON.stringify({ questions: [{ q: "q", a: "a" }] })).error,
    ).toMatch(/non-empty string "id"/);
  });

  it("rejects duplicate ids inside one fence", () => {
    expect(
      parseQuiz(
        JSON.stringify({
          questions: [
            { id: "same", q: "one", a: "a", check, review },
            { id: "same", q: "two", a: "b", check, review },
          ],
        }),
      ).error,
    ).toMatch(/duplicate question id "same"/);
  });

  it("refuses a question with no check, or no chapter to read again", () => {
    const one = (q: object) => parseQuiz(JSON.stringify({ questions: [q] }));
    expect(one({ id: "x", q: "q", a: "a", review }).error).toMatch(/check/);
    expect(one({ id: "x", q: "q", a: "a", check }).error).toMatch(/review/);
  });

  it("returns curated invalid-JSON phrasing, not a raw V8 SyntaxError", () => {
    const parsed = parseQuiz("{ not json");
    expect(parsed.error).toBe("invalid JSON");
  });

  it("reads an applied task's time and full reply, and refuses half of one", () => {
    const quiz = (task: unknown) => parseQuiz(JSON.stringify({ questions: [{ id: "q0", q: "Q", a: "A", check, review }], task }));
    expect(quiz({ minutes: 50, example: "Done." }).task).toEqual({ minutes: 50, example: "Done." });
    for (const bad of [null, {}, { minutes: 50 }, { minutes: 1.5, example: "x" }, { minutes: 5, example: " " }]) {
      expect(quiz(bad).error).toMatch(/"task" needs/);
    }
  });
});
