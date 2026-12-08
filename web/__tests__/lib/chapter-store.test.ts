/**
 * @jest-environment jsdom
 */
import { firstUnread, parseRead, readSnapshot, setChapterRead, subscribeRead } from "@/lib/chapter-store";

beforeEach(() => window.localStorage.clear());

describe("chapter-store", () => {
  it("records read chapters by index, in order", () => {
    setChapterRead("01-foundations", 2, true);
    setChapterRead("01-foundations", 0, true);
    expect(readSnapshot("01-foundations")).toBe("0,2");
    expect([...parseRead(readSnapshot("01-foundations"))]).toEqual([0, 2]);
    setChapterRead("01-foundations", 0, false);
    expect(readSnapshot("01-foundations")).toBe("2");
  });

  it("keeps each lesson apart and stays out of the synced qc:* namespace", () => {
    setChapterRead("a", 1, true);
    expect(readSnapshot("b")).toBe("");
    expect(Object.keys(window.localStorage).some((k) => k.startsWith("qc:"))).toBe(false);
  });

  it("ignores anything in storage that is not a chapter index", () => {
    expect([...parseRead("1,x,-2,3.5,,7,99999")]).toEqual([1, 7]);
  });

  it("tells subscribers when a chapter is marked", () => {
    const seen = jest.fn();
    const stop = subscribeRead(seen);
    setChapterRead("a", 0, true);
    expect(seen).toHaveBeenCalledTimes(1);
    stop();
    setChapterRead("a", 1, true);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("opens at the first chapter not yet read", () => {
    expect(firstUnread(new Set(), 5)).toBe(0);
    expect(firstUnread(new Set([0, 1]), 5)).toBe(2);
    expect(firstUnread(new Set([0, 2]), 5)).toBe(1);
    // Everything read: start again from the top.
    expect(firstUnread(new Set([0, 1, 2]), 3)).toBe(0);
  });
});
