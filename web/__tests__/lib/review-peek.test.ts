/**
 * @jest-environment jsdom
 */
import { markPeeked, wasPeeked } from "@/lib/review-peek";
import { gradeCard, getCardState } from "@/lib/review-store";
import { setCurrentOwner } from "@/lib/progress-owner";

const DAY = 86_400_000;

describe("review-peek", () => {
  beforeEach(() => {
    localStorage.clear();
    setCurrentOwner(null);
  });

  it("a card is unmarked until its answer is shown", () => {
    gradeCard("challenge:a", "good");
    expect(wasPeeked("challenge:a")).toBe(false);
    markPeeked("challenge:a");
    expect(wasPeeked("challenge:a")).toBe(true);
  });

  it("marks one card only", () => {
    gradeCard("challenge:a", "good");
    gradeCard("challenge:b", "good");
    markPeeked("challenge:a");
    expect(wasPeeked("challenge:b")).toBe(false);
  });

  it("survives a reload: the mark is stored, outside the synced qc:* space", () => {
    gradeCard("challenge:a", "good");
    markPeeked("challenge:a");
    const keys = Object.keys(localStorage).filter((k) => k.startsWith("ql-peeked:"));
    expect(keys).toHaveLength(1);
    expect(Object.keys(localStorage).some((k) => k.startsWith("qc:") && k.includes("peek"))).toBe(
      false
    );
    // A fresh module instance reads the same mark, the way a reloaded page does.
    jest.isolateModules(() => {
      const fresh = require("@/lib/review-peek") as typeof import("@/lib/review-peek");
      expect(fresh.wasPeeked("challenge:a")).toBe(true);
    });
  });

  it("clears itself when the card is graded: the next due window starts unmarked", () => {
    const t0 = Date.UTC(2026, 11, 1);
    gradeCard("challenge:a", "good", t0);
    const due = getCardState("challenge:a")!.dueEpochDay;
    markPeeked("challenge:a");
    expect(wasPeeked("challenge:a")).toBe(true);
    // The learner solves it with the answer shown; grading moves the window.
    gradeCard("challenge:a", "again", due * DAY);
    expect(wasPeeked("challenge:a")).toBe(false);
  });

  it("a peek by one account does not mark the same card for another on this browser", () => {
    gradeCard("challenge:a", "good");
    markPeeked("challenge:a");
    setCurrentOwner("other-learner");
    gradeCard("challenge:a", "good");
    expect(wasPeeked("challenge:a")).toBe(false);
  });

  it("falls back to memory when storage throws, so the mark holds for the session", () => {
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    try {
      markPeeked("challenge:z");
      expect(wasPeeked("challenge:z")).toBe(true);
      expect(wasPeeked("challenge:y")).toBe(false);
    } finally {
      set.mockRestore();
      get.mockRestore();
    }
  });
});
