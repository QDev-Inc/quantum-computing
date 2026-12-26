import { isAppliedTask, parseQuiz, quizCardId } from "@/lib/quiz-schema";

describe("quizCardId", () => {
  it("prefixes the author id so it cannot collide with a bare qcard id", () => {
    expect(quizCardId("prereq-born-rule-sentence")).toBe(
      "quiz:prereq-born-rule-sentence",
    );
  });
});

describe("parseQuiz", () => {
  const ok = {
    questions: [
      {
        id: "a",
        q: "Question A?",
        a: "Answer A.",
        hint: "A nudge.",
      },
      { id: "b", q: "Question B?", a: "Answer B." },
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
            { id: "same", q: "one", a: "a" },
            { id: "same", q: "two", a: "b" },
          ],
        }),
      ).error,
    ).toMatch(/duplicate question id "same"/);
  });

  describe("an applied task", () => {
    const task = { id: "t", q: "q", a: "a", rubric: ["one"], example: "worked" };
    const error = (...questions: unknown[]) => parseQuiz(JSON.stringify({ questions })).error;

    it("needs both a rubric and an example", () => {
      expect(error(task)).toBeUndefined();
      expect(isAppliedTask(parseQuiz(JSON.stringify({ questions: [task] })).questions[0])).toBe(true);
      expect(isAppliedTask(parseQuiz(JSON.stringify(ok)).questions[0])).toBe(false);
      expect(error({ ...task, example: undefined })).toMatch(/needs a string "example"/);
      expect(error({ ...task, example: " " })).toMatch(/needs a string "example"/);
      expect(error({ ...task, rubric: undefined })).toMatch(/"rubric" must be a list/);
    });

    it("rejects a rubric that is not a list of lines", () => {
      for (const rubric of [[], "one", ["one", ""], ["one", 2]]) {
        expect(error({ ...task, rubric })).toMatch(/"rubric" must be a list/);
      }
    });

    it("takes its own time as whole minutes", () => {
      const at = (minutes: unknown) =>
        parseQuiz(JSON.stringify({ questions: [{ id: "a", q: "q", a: "a", rubric: ["r"], example: "e", minutes }] }));
      expect(at(50)).toMatchObject({ questions: [{ minutes: 50 }] });
      expect(at(50).error).toBeUndefined();
      for (const bad of [0, -5, 1.5, "50"]) expect(at(bad).error).toMatch(/"minutes"/);
    });

    it("stands alone in its fence", () => {
      expect(error(task, { id: "b", q: "q", a: "a" })).toMatch(/only question/);
    });
  });

  it("returns curated invalid-JSON phrasing, not a raw V8 SyntaxError", () => {
    const parsed = parseQuiz("{ not json");
    expect(parsed.error).toBe("invalid JSON");
  });
});
