/**
 * @jest-environment jsdom
 */
import type { ReactNode } from "react";
import { renderHook, act } from "@testing-library/react";
import { LocaleProvider } from "@/i18n";
import { useWorkspace } from "@/hooks/use-workspace";
import { recordBest } from "@/lib/skill-measure";
import { setCardContent } from "@/lib/review-store";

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

describe("useWorkspace — language", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("rebuilds the module names when the reader changes language", () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <LocaleProvider>{children}</LocaleProvider>
    );
    const { result } = renderHook(() => useWorkspace(), { wrapper });
    const title = () => result.current?.sections.find((s) => s.slug === "03-algorithms")?.title;
    expect(title()).toBe("Quantum Algorithms");

    // Only the language changes: no qc-progress event, no store write.
    act(() => {
      localStorage.setItem("qc:locale", "es");
      window.dispatchEvent(new Event("qc-locale-change"));
    });
    expect(title()).toBe("Algoritmos cuánticos");
  });
});
