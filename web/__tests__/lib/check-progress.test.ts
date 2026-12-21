/**
 * @jest-environment jsdom
 */
import { checkCounts, checkMarks, countMarks, isRetained, isTried, showsChecks } from "@/lib/check-progress";
import { RETENTION_STABILITY, masteryCount } from "@/lib/runbook";
import { newCard, schedule, type CardState, type Grade } from "@/lib/review-schedule";
import { getAllCardStates, getCardState, gradeCardIfDue, setCardContent } from "@/lib/review-store";
import { markPeeked, wasPeeked } from "@/lib/review-peek";
import { ratingForPrediction, ratingForSolve } from "@/lib/challenge-review";

const DAY = 86_400_000;
const T0 = 20_000 * DAY;

beforeEach(() => localStorage.clear());

/** Grade a card on each due day in turn, as a learner who always shows up on time. */
function review(id: string, grades: Grade[], start = T0): number {
  let now = start;
  for (const grade of grades) {
    const state = gradeCardIfDue(id, grade, now);
    if (!state) throw new Error("the card was not due");
    now = state.dueEpochDay * DAY;
  }
  return now;
}

describe("showsChecks", () => {
  it("shows a count for a section with checks once it is started by reading or by one check tried", () => {
    expect(showsChecks({ total: 20, tried: 0 }, false)).toBe(false);
    expect(showsChecks({ total: 20, tried: 0 }, true)).toBe(true);
    expect(showsChecks({ total: 20, tried: 1 }, false)).toBe(true);
    expect(showsChecks({ total: 0, tried: 0 }, true)).toBe(false);
  });
});

describe("tried", () => {
  it("is true for a graded miss with no schedule record, which is never retained", () => {
    const none = () => null;
    expect(checkMarks(["a", "b"], none, (id) => id === "a")).toBe("t-");
    expect(isTried(null, true)).toBe(true);
    expect(isRetained(null)).toBe(false);
  });

  it("is false for a card with no schedule record and true once an answer is graded", () => {
    expect(isTried(getCardState("a"))).toBe(false);
    gradeCardIfDue("a", "again", T0);
    expect(isTried(getCardState("a"))).toBe(true);
  });

  it("is not set by anything short of a grade: content cached, an answer shown", () => {
    // A widget caches its content on mount, and /review can show the answer.
    setCardContent("a", { prompt: "p", answer: "x" });
    markPeeked("a");
    expect(wasPeeked("a")).toBe(true);
    expect(checkCounts(["a"])).toEqual({ total: 1, tried: 0, retained: 0 });
  });

  it("does not count a record that cannot be read as a schedule", () => {
    localStorage.setItem("qc:card:a", "{}");
    localStorage.setItem("qc:card:b", "not json");
    expect(checkCounts(["a", "b"])).toEqual({ total: 2, tried: 0, retained: 0 });
  });
});

describe("retained", () => {
  it("means what the Runbook means: the interval has reached three weeks", () => {
    const at = (stability: number): CardState => ({ ...newCard(0), stability });
    expect(isRetained(at(RETENTION_STABILITY - 1))).toBe(false);
    expect(isRetained(at(RETENTION_STABILITY))).toBe(true);
    expect(isRetained(null)).toBe(false);
  });

  it("agrees with the Runbook's count over the same cards", () => {
    review("a", ["good", "good", "good", "good"]);
    review("b", ["good", "good"]);
    review("c", ["again"]);
    const ids = ["a", "b", "c", "never-met"];
    expect(checkCounts(ids).retained).toBe(masteryCount(getAllCardStates()));
    expect(checkCounts(ids)).toEqual({ total: 4, tried: 3, retained: 1 });
  });

  it("cannot be reached on the day a card is first answered, however it is rated", () => {
    for (const grade of ["hard", "good", "easy", "guess"] as Grade[]) {
      expect(isRetained(schedule(newCard(0), grade, 0))).toBe(false);
    }
  });

  it("cannot be reached by answering again before the card is due", () => {
    gradeCardIfDue("a", "good", T0);
    for (let i = 0; i < 50; i++) expect(gradeCardIfDue("a", "easy", T0 + 1000 * i)).toBeNull();
    expect(checkCounts(["a"])).toEqual({ total: 1, tried: 1, retained: 0 });
  });

  it("is lost on a miss", () => {
    const now = review("a", ["good", "good", "good", "good"]);
    expect(checkMarks(["a"])).toBe("r");
    gradeCardIfDue("a", "again", now);
    expect(checkMarks(["a"])).toBe("t");
  });

  it("is lost, not gained, by a solve made with the answer shown", () => {
    // A retained card comes due; the learner opens "Show a correct answer" and
    // then solves it. Each widget grades that solve through these adapters.
    const now = review("a", ["good", "good", "good", "good"]);
    markPeeked("a");
    gradeCardIfDue("a", ratingForSolve(0, wasPeeked("a")), now);
    expect(checkMarks(["a"])).toBe("t");

    const later = review("b", ["good", "good", "good", "good"]);
    markPeeked("b");
    gradeCardIfDue("b", ratingForPrediction(true, wasPeeked("b")), later);
    expect(checkMarks(["b"])).toBe("t");
  });

  it("is never reached by a card that is only ever solved with the answer shown", () => {
    let now = T0;
    for (let i = 0; i < 30; i++) {
      markPeeked("a");
      const state = gradeCardIfDue("a", ratingForSolve(0, wasPeeked("a")), now)!;
      now = state.dueEpochDay * DAY;
    }
    expect(checkCounts(["a"])).toEqual({ total: 1, tried: 1, retained: 0 });
  });
});

describe("checkMarks", () => {
  it("gives one mark per card, in order", () => {
    review("r", ["good", "good", "good", "good"]);
    review("t", ["good"]);
    expect(checkMarks(["t", "none", "r"])).toBe("t-r");
    expect(countMarks("t-r")).toEqual({ total: 3, tried: 2, retained: 1 });
    expect(countMarks("")).toEqual({ total: 0, tried: 0, retained: 0 });
  });
});
