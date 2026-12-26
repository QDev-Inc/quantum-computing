/**
 * @jest-environment jsdom
 */
import { readNextLesson } from "@/lib/next-step";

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
});
