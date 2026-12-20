/**
 * @jest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import { useDocumentTitle } from "@/hooks/use-document-title";

describe("useDocumentTitle", () => {
  beforeEach(() => {
    document.title = "Quantum Algorithms — Quantum Learner";
  });

  it("leaves the tab alone when given no title", () => {
    const { unmount } = renderHook(() => useDocumentTitle(null));
    expect(document.title).toBe("Quantum Algorithms — Quantum Learner");
    unmount();
    expect(document.title).toBe("Quantum Algorithms — Quantum Learner");
  });

  it("sets the title and puts the earlier one back on the way out", () => {
    const { unmount } = renderHook(() => useDocumentTitle("Algoritmos cuánticos — Quantum Learner"));
    expect(document.title).toBe("Algoritmos cuánticos — Quantum Learner");
    unmount();
    expect(document.title).toBe("Quantum Algorithms — Quantum Learner");
  });

  it("does not put the earlier title back over one the router has written since", () => {
    const { unmount } = renderHook(() => useDocumentTitle("Algoritmos cuánticos — Quantum Learner"));
    // A move to another page: its title is in place before this hook cleans up.
    document.title = "Glossary — Quantum Learner";
    unmount();
    expect(document.title).toBe("Glossary — Quantum Learner");
  });

  it("takes the tab back when the framework writes the page's own title after it", async () => {
    const { unmount } = renderHook(() => useDocumentTitle("Algoritmos cuánticos — Quantum Learner"));
    // Hydration writes the exported English title a moment after the first paint.
    await act(async () => {
      document.title = "Quantum Algorithms — Quantum Learner";
    });
    expect(document.title).toBe("Algoritmos cuánticos — Quantum Learner");
    unmount();
    expect(document.title).toBe("Quantum Algorithms — Quantum Learner");
  });

  it("gives back the next page's title when that page was written while it was still mounted", async () => {
    const { unmount } = renderHook(() => useDocumentTitle("Algoritmos cuánticos — Quantum Learner"));
    await act(async () => {
      document.title = "Glossary — Quantum Learner";
    });
    unmount();
    expect(document.title).toBe("Glossary — Quantum Learner");
  });

  it("stops watching once it is gone", async () => {
    const { unmount } = renderHook(() => useDocumentTitle("Algoritmos cuánticos — Quantum Learner"));
    unmount();
    await act(async () => {
      document.title = "Glossary — Quantum Learner";
    });
    expect(document.title).toBe("Glossary — Quantum Learner");
  });

  it("follows a change of title, as when one lesson gives way to the next", () => {
    const { rerender } = renderHook(({ title }: { title: string | null }) => useDocumentTitle(title), {
      initialProps: { title: "Algoritmos cuánticos — Quantum Learner" as string | null },
    });
    // The router writes the next lesson's English title, then the hook's turn.
    document.title = "Quantum Machine Learning — Quantum Learner";
    rerender({ title: "Aprendizaje automático cuántico — Quantum Learner" });
    expect(document.title).toBe("Aprendizaje automático cuántico — Quantum Learner");
  });
});
