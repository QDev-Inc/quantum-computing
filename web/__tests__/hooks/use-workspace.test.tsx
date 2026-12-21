/**
 * @jest-environment jsdom
 */
import { renderHook, act } from "@testing-library/react";
import { useWorkspace } from "@/hooks/use-workspace";
import { recordBest } from "@/lib/skill-measure";
import { setCardContent } from "@/lib/review-store";
import { noteChapterTotal, setChapterRead } from "@/lib/chapter-store";
import { markAttempted } from "@/lib/check-attempts";
import { sectionCheckIds } from "@/lib/check-map";

/**
 * The snapshot-key regression: useWorkspace's external-store snapshot must
 * include the qc:measure store, or the Records zone renders stale personal
 * bests until an UNRELATED store (a grade, a section flag) happens to change.
 * Every qc-progress dispatch below touches ONLY the measurement store.
 */
describe("useWorkspace — measurement store invalidation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("a NEW personal best appears in records on the next qc-progress", () => {
    const { result } = renderHook(() => useWorkspace());
    expect(result.current?.records).toEqual([]);

    act(() => {
      setCardContent("challenge:bell", {
        prompt: "Build a Bell pair",
        answer: "",
        kind: "challenge",
      });
      recordBest("challenge:bell", { gates: 4 });
      window.dispatchEvent(new Event("qc-progress"));
    });

    expect(result.current?.records).toEqual([
      { id: "challenge:bell", title: "Build a Bell pair", gates: 4 },
    ]);
  });

  it("an IMPROVED best (same card, fewer gates) refreshes live", () => {
    setCardContent("challenge:bell", {
      prompt: "Build a Bell pair",
      answer: "",
      kind: "challenge",
    });
    recordBest("challenge:bell", { gates: 4 });
    const { result } = renderHook(() => useWorkspace());
    expect(result.current?.records).toEqual([expect.objectContaining({ gates: 4 })]);

    // The count of measurements is unchanged — only the gates minimum moves,
    // so this catches a snapshot that keys on count alone.
    act(() => {
      recordBest("challenge:bell", { gates: 2 });
      window.dispatchEvent(new Event("qc-progress"));
    });

    expect(result.current?.records).toEqual([expect.objectContaining({ gates: 2 })]);
  });
});

/**
 * The map counts a section's checks once the section is started. Two of the
 * ways to start one change nothing in the review store: a chapter marked read
 * (a `ql-*` bookmark, on its own channel) and a circuit check answered wrong.
 */
describe("useWorkspace: a section started without a grade", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const foundations = (model: ReturnType<typeof useWorkspace>) =>
    model!.sections.find((s) => s.slug === "01-foundations")!;

  it("a chapter marked read reaches the map at once", () => {
    const { result } = renderHook(() => useWorkspace());
    expect(foundations(result.current).chaptersRead).toBe(0);
    act(() => {
      noteChapterTotal("01-foundations", 12);
      setChapterRead("01-foundations", 0, true);
    });
    expect(foundations(result.current).chaptersRead).toBe(1);
  });

  it("a circuit check answered wrong reaches the map at once", () => {
    const circuit = sectionCheckIds("01-foundations").find((id) => id.startsWith("challenge:"))!;
    const { result } = renderHook(() => useWorkspace());
    expect(foundations(result.current).checks.tried).toBe(0);
    act(() => markAttempted(circuit));
    expect(foundations(result.current).checks.tried).toBe(1);
  });
});
