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

describe("chapter progress for the sidebar and the home page", () => {
  // Imported lazily so this block reads on its own.
  const store = () => jest.requireActual<typeof import("@/lib/chapter-store")>("@/lib/chapter-store");

  it("has nothing to say about a lesson this browser has never opened", () => {
    expect(store().progressSnapshot("01-foundations")).toBe("");
    expect(store().parseProgress("")).toBeNull();
  });

  it("reports chapters read out of the total the lesson recorded", () => {
    store().noteChapterTotal("01-foundations", 10);
    setChapterRead("01-foundations", 0, true);
    setChapterRead("01-foundations", 3, true);
    expect(store().progressSnapshot("01-foundations")).toBe("2/10");
    expect(store().parseProgress("2/10")).toEqual({ read: 2, total: 10 });
  });

  it("does not count a read mark past the end, after a lesson is restructured", () => {
    store().noteChapterTotal("a", 3);
    setChapterRead("a", 1, true);
    setChapterRead("a", 9, true);
    expect(store().progressSnapshot("a")).toBe("1/3");
  });

  it("remembers a lesson set as the reader's place, and tells its readers", () => {
    const heard = jest.fn();
    const stop = subscribeRead(heard);
    store().setLastLesson("00-prereqs");
    store().setLastLesson("00-prereqs");
    stop();
    expect(store().lastLessonSnapshot()).toBe("00-prereqs");
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("remembers the lesson a chapter was last marked in", () => {
    expect(store().lastLessonSnapshot()).toBe("");
    setChapterRead("01-foundations", 0, true);
    setChapterRead("03-algorithms", 0, true);
    expect(store().lastLessonSnapshot()).toBe("03-algorithms");
    // Reading a chapter a second time is not a new place, and un-marking is not reading.
    setChapterRead("01-foundations", 0, true);
    setChapterRead("01-foundations", 0, false);
    expect(store().lastLessonSnapshot()).toBe("03-algorithms");
  });
});

describe("marks made before Linear Algebra's quiz moved up", () => {
  const LESSON = "00-linear-algebra";
  const KEY = `ql-read:${LESSON}`;
  // The old page, by number: … 8 Hands-On, 9 Self-Assessment, 10 References, 11 Check yourself.
  // The page now:            … 8 Check yourself, 9 Hands-On, 10 Self-Assessment, 11 References.
  const store = () => jest.requireActual<typeof import("@/lib/chapter-store")>("@/lib/chapter-store");

  it("still mark the same chapters", () => {
    window.localStorage.setItem(KEY, "0,1,4,8");
    expect(readSnapshot(LESSON)).toBe("0,1,4,9"); // Hands-On, at its new place
    window.localStorage.setItem(KEY, "11");
    expect(readSnapshot(LESSON)).toBe("8"); // the quiz
  });

  it("are not rewritten by reading them, and gain new marks in the same numbers", () => {
    window.localStorage.setItem(KEY, "0,8");
    readSnapshot(LESSON);
    expect(window.localStorage.getItem(KEY)).toBe("0,8");
    setChapterRead(LESSON, 8, true); // the quiz, where it is now
    expect(window.localStorage.getItem(KEY)).toBe("0,8,11");
    expect(readSnapshot(LESSON)).toBe("0,8,9");
    setChapterRead(LESSON, 9, false); // Hands-On
    expect(window.localStorage.getItem(KEY)).toBe("0,11");
  });

  it("on a chapter the lesson no longer has are kept, and count for no other chapter", () => {
    window.localStorage.setItem(`ql-total:${LESSON}`, "12");
    // 12 is not in this lesson's order, as a removed chapter's number would not be.
    window.localStorage.setItem(KEY, "0,12");
    expect(readSnapshot(LESSON)).toBe("0");
    expect(store().progressSnapshot(LESSON)).toBe("1/12");
    setChapterRead(LESSON, 1, true);
    expect(window.localStorage.getItem(KEY)).toBe("0,1,12");
  });

  it("keep a finished lesson finished, and send an unfinished one to the right chapter", () => {
    window.localStorage.setItem(`ql-total:${LESSON}`, "12");
    window.localStorage.setItem(KEY, "0,1,2,3,4,5,6,7,8,9,10,11");
    expect(store().progressSnapshot(LESSON)).toBe("12/12");
    // Everything but the quiz, which was last: the first unread chapter is the quiz.
    window.localStorage.setItem(KEY, "0,1,2,3,4,5,6,7,8,9,10");
    expect(store().progressSnapshot(LESSON)).toBe("11/12");
    expect(firstUnread(parseRead(readSnapshot(LESSON)), 12)).toBe(8);
  });
});
