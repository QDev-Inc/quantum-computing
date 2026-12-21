/**
 * @jest-environment jsdom
 */
import {
  attemptedCount,
  attemptedSnapshot,
  attemptedStorageKey,
  markAttempted,
  parseAttempted,
  wasAttempted,
} from "@/lib/check-attempts";
import { checkCounts } from "@/lib/check-progress";
import { PROGRESS_EVENT_NAME, dueCount, getAllCardIds, getCardState, gradeCardIfDue } from "@/lib/review-store";
import { masteryCount } from "@/lib/runbook";
import { getAllCardStates } from "@/lib/review-store";

beforeEach(() => localStorage.clear());

describe("a graded miss", () => {
  it("is recorded once, outside qc:*, for this owner", () => {
    expect(wasAttempted("challenge:a")).toBe(false);
    markAttempted("challenge:a");
    markAttempted("challenge:a");
    markAttempted("debug:b");
    expect(wasAttempted("challenge:a")).toBe(true);
    expect(attemptedCount()).toBe(2);
    expect(attemptedStorageKey()).toBe("ql-tried:anon");
    expect(localStorage.getItem("ql-tried:anon")).toBe('["challenge:a","debug:b"]');
    expect(Object.keys(localStorage).filter((k) => k.startsWith("qc:"))).toEqual([]);
  });

  it("announces itself on the progress channel, and only when something changed", () => {
    const heard = jest.fn();
    window.addEventListener(PROGRESS_EVENT_NAME, heard);
    markAttempted("challenge:a");
    markAttempted("challenge:a");
    window.removeEventListener(PROGRESS_EVENT_NAME, heard);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("counts as tried and leaves the schedule alone", () => {
    markAttempted("challenge:a");
    expect(checkCounts(["challenge:a", "challenge:b"])).toEqual({ total: 2, tried: 1, retained: 0 });
    // No schedule record: not tracked, not due, not retained.
    expect(getCardState("challenge:a")).toBeNull();
    expect(getAllCardIds()).toEqual([]);
    expect(dueCount()).toBe(0);
    expect(masteryCount(getAllCardStates())).toBe(0);
    // The first solve is still the card's first grade.
    const graded = gradeCardIfDue("challenge:a", "good");
    expect(graded?.reps).toBe(1);
    expect(checkCounts(["challenge:a"])).toEqual({ total: 1, tried: 1, retained: 0 });
  });

  it("reads a damaged value as no marks", () => {
    localStorage.setItem("ql-tried:anon", '{"challenge:a":1}');
    expect(wasAttempted("challenge:a")).toBe(false);
    expect(attemptedCount()).toBe(0);
    expect(parseAttempted("[1]")).toBeNull();
    expect(parseAttempted("nope")).toBeNull();
    expect(parseAttempted("")).toBeNull();
    markAttempted("challenge:a");
    expect(attemptedSnapshot()).toBe('["challenge:a"]');
  });

  it("holds for the session when storage refuses the write", () => {
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    markAttempted("bloch:z");
    expect(wasAttempted("bloch:z")).toBe(true);
    set.mockRestore();
    get.mockRestore();
  });
});
