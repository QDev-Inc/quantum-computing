/**
 * @jest-environment jsdom
 */
import { setChapterRead } from "@/lib/chapter-store";
import { noteLessonOpened, readNextLesson } from "@/lib/next-step";

const opened = (slug: string, total: number, read = "") => {
  localStorage.setItem(`ql-total:${slug}`, String(total));
  if (read) localStorage.setItem(`ql-read:${slug}`, read);
};
const complete = (slug: string) => localStorage.setItem(`qc:section:${slug}`, "1");
const last = (slug: string) => localStorage.setItem("ql-last", slug);

describe("readNextLesson", () => {
  beforeEach(() => localStorage.clear());

  it("has a newcomer start", () => {
    expect(readNextLesson()?.kind).toBe("start");
  });

  it("returns to the lesson last opened, at its first unread chapter", () => {
    opened("00-prereqs", 12, "0,1");
    opened("02-hardware", 9, "0,2");
    last("02-hardware");
    expect(readNextLesson()).toEqual({ kind: "continue", slug: "02-hardware", chapter: 2, total: 9 });
  });

  it("goes on to the lesson after a finished one", () => {
    opened("01-foundations", 3, "0,1,2");
    last("01-foundations");
    expect(readNextLesson()).toEqual({ kind: "next", slug: "02-hardware", chapter: null, total: null });
  });

  it("passes over lessons already complete, and continues one that is part read", () => {
    complete("01-foundations");
    complete("02-hardware");
    opened("03-algorithms", 8, "0");
    last("01-foundations");
    expect(readNextLesson()).toMatchObject({ kind: "continue", slug: "03-algorithms", chapter: 2 });
  });

  it("comes back for a lesson skipped in the middle, but never for the on-ramps a reader skipped", () => {
    for (const s of ["01-foundations", "02-hardware", "04-quantum-ml", "05-quantum-chemistry", "06-hybrid-jobs"]) complete(s);
    last("06-hybrid-jobs");
    expect(readNextLesson()).toMatchObject({ kind: "next", slug: "03-algorithms" });
    complete("03-algorithms");
    expect(readNextLesson()).toBeNull();
  });

  it("works from completion alone, when a restored backup carries no last lesson", () => {
    complete("00-linear-algebra");
    expect(readNextLesson()).toMatchObject({ kind: "next", slug: "00-prereqs" });
  });

  it("goes back to a lesson part read further on before an untouched one, but not back down the path", () => {
    opened("00-prereqs", 14, "0,1");
    complete("01-foundations");
    last("01-foundations");
    expect(readNextLesson()).toMatchObject({ kind: "next", slug: "02-hardware" });
    opened("03-algorithms", 12, "0,1,2,3");
    expect(readNextLesson()).toEqual({ kind: "continue", slug: "03-algorithms", chapter: 5, total: 12 });
  });

  it("does not count looking at an on-ramp as starting it", () => {
    for (const s of ["01-foundations", "02-hardware", "03-algorithms", "04-quantum-ml", "05-quantum-chemistry", "06-hybrid-jobs"]) complete(s);
    last("06-hybrid-jobs");
    opened("00-prereqs", 14);
    expect(readNextLesson()).toBeNull();
  });

  it("still has a visitor who only took the placement quiz find where to start", () => {
    opened("00-prereqs", 14);
    expect(readNextLesson()?.kind).toBe("start");
  });
});

describe("opening a lesson", () => {
  const algorithms = { kind: "continue", slug: "03-algorithms", chapter: 5, total: 12 };
  beforeEach(() => localStorage.clear());

  it("makes it the reader's place when they have none", () => {
    noteLessonOpened("01-foundations");
    expect(readNextLesson()).toMatchObject({ kind: "continue", slug: "01-foundations" });
    // Nothing read there yet, so opening another moves on.
    noteLessonOpened("00-prereqs");
    expect(readNextLesson()).toMatchObject({ kind: "continue", slug: "00-prereqs" });
  });

  it("never costs the reader the lesson they are partway through", () => {
    complete("01-foundations");
    opened("03-algorithms", 12, "0,1,2,3");
    last("03-algorithms");
    for (const slug of ["01-foundations", "00-prereqs", "02-hardware"]) {
      noteLessonOpened(slug);
      expect(readNextLesson()).toEqual(algorithms);
    }
    // The same when the place on record is a finished lesson before it.
    last("01-foundations");
    noteLessonOpened("02-hardware");
    expect(readNextLesson()).toEqual(algorithms);
  });

  it("moves the place as soon as a chapter is read there", () => {
    opened("03-algorithms", 12, "0,1,2,3");
    last("03-algorithms");
    opened("02-hardware", 11);
    noteLessonOpened("02-hardware");
    setChapterRead("02-hardware", 0, true);
    expect(readNextLesson()).toEqual({ kind: "continue", slug: "02-hardware", chapter: 2, total: 11 });
  });

  it("does not move the place for a finished lesson", () => {
    complete("01-foundations");
    complete("03-algorithms");
    last("03-algorithms");
    noteLessonOpened("01-foundations");
    expect(readNextLesson()).toMatchObject({ kind: "next", slug: "04-quantum-ml" });
  });
});
