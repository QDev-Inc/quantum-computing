/**
 * @jest-environment jsdom
 */
import { resolveValve, readWorkspace, LAB_HREF } from "@/lib/workspace";
import { gradeCard, setCardContent } from "@/lib/review-store";
import { setSectionComplete } from "@/lib/progress-store";
import { getSections } from "@/lib/sections";
import { sectionCheckIds } from "@/lib/check-map";

// The Valve is the page's whole thesis, so its precedence must be provable as a pure
// function of (due, tracked, daysUntilNext, firstIncomplete).
describe("resolveValve — deterministic precedence", () => {
  const incomplete = { slug: "02-hardware", title: "Quantum Hardware on Amazon Braket" };

  it("1. due > 0 → Review N cards → /review (the review case; the count IS the line)", () => {
    const v = resolveValve({ due: 7, tracked: 60, daysUntilNext: 3, firstIncomplete: incomplete });
    expect(v).toEqual({
      kind: "review",
      headline: "",
      cta: "Review 7 cards",
      href: "/review",
      external: false,
    });
  });

  it("1b. singularises a single due card", () => {
    expect(resolveValve({ due: 1, tracked: 5, daysUntilNext: 1, firstIncomplete: null }).cta).toBe(
      "Review 1 card",
    );
  });

  it("2. due 0, modules remain → next-Rep line + Continue {first incomplete}", () => {
    const v = resolveValve({ due: 0, tracked: 40, daysUntilNext: 3, firstIncomplete: incomplete });
    expect(v.kind).toBe("continue");
    expect(v.headline).toBe("Nothing is due. Next Rep in 3 days.");
    expect(v.cta).toBe("Continue Quantum Hardware on Amazon Braket");
    expect(v.href).toBe("/learn/02-hardware");
    expect(v.external).toBe(false);
  });

  it("2b. singularises a one-day wait", () => {
    expect(
      resolveValve({ due: 0, tracked: 40, daysUntilNext: 1, firstIncomplete: incomplete }).headline,
    ).toBe("Nothing is due. Next Rep in 1 day.");
  });

  it("3. due 0, all modules complete → same line + Open the lab (external)", () => {
    const v = resolveValve({ due: 0, tracked: 40, daysUntilNext: 5, firstIncomplete: null });
    expect(v.kind).toBe("lab");
    expect(v.cta).toBe("Open the lab");
    expect(v.href).toBe(LAB_HREF);
    expect(v.external).toBe(true);
  });

  it("4. tracked 0, nothing opened → where to start (checked BEFORE continue, even with an incomplete module)", () => {
    const v = resolveValve({ due: 0, tracked: 0, daysUntilNext: null, firstIncomplete: incomplete });
    expect(v.kind).toBe("start");
    expect(v.headline).toBe("You have not answered a question yet.");
    expect(v.cta).toBe("Find where to start");
    // Not the first module for everyone: the home page's block picks one of
    // three by what the reader can already do.
    expect(v.href).toBe("/#where-to-start");
  });

  it("4b. tracked 0 but a lesson opened → back to that lesson", () => {
    const v = resolveValve({ due: 0, tracked: 0, daysUntilNext: null, firstIncomplete: incomplete, started: true });
    expect(v.kind).toBe("continue");
    expect(v.headline).toBe("You have not answered a question yet.");
    expect(v.href).toBe("/learn/02-hardware");
  });

  it("4c. cards but no lesson started → where to start, keeping the next-due line", () => {
    const v = resolveValve({ due: 0, tracked: 3, daysUntilNext: 2, firstIncomplete: incomplete, started: false });
    expect(v.kind).toBe("start");
    expect(v.headline).toBe("Nothing is due. Next Rep in 2 days.");
    expect(v.href).toBe("/#where-to-start");
  });

  it("falls back to a generic line when nothing is pending (daysUntilNext null)", () => {
    expect(
      resolveValve({ due: 0, tracked: 40, daysUntilNext: null, firstIncomplete: incomplete })
        .headline,
    ).toBe("Nothing is due right now.");
  });

  it("is never blank and never congratulates", () => {
    for (const v of [
      resolveValve({ due: 3, tracked: 3, daysUntilNext: null, firstIncomplete: incomplete }),
      resolveValve({ due: 0, tracked: 3, daysUntilNext: 2, firstIncomplete: incomplete }),
      resolveValve({ due: 0, tracked: 3, daysUntilNext: 2, firstIncomplete: null }),
      resolveValve({ due: 0, tracked: 0, daysUntilNext: null, firstIncomplete: null }),
    ]) {
      expect(v.cta.length).toBeGreaterThan(0);
      expect(v.cta).not.toMatch(/congrat|great job|well done|nice/i);
    }
  });
});

describe("readWorkspace — the single local read", () => {
  beforeEach(() => localStorage.clear());

  it("renders honest zeros with no data (fully truthful signed out)", () => {
    const m = readWorkspace(100);
    expect(m.mastery).toBe(0);
    expect(m.spectrum.tracked).toBe(0);
    expect(m.due).toBe(0);
    expect(m.records).toEqual([]);
    expect(m.sparse).toEqual([]); // below the threshold → the honest interval list (empty)
    expect(m.valve.kind).toBe("start"); // tracked 0
    expect(m.sectionsTotal).toBe(getSections().length);
    // The catalog is present and honest even with no account.
    expect(m.sections).toHaveLength(8);
    expect(m.runnableTotal).toBe(42);
  });

  it("counts each section's checks from the check map, tried and retained", () => {
    const ids = sectionCheckIds("02-hardware");
    const store = (id: string, stability: number) =>
      localStorage.setItem(
        `qc:card:${id}`,
        JSON.stringify({ reps: 1, lapses: 0, stability, difficulty: 5, dueEpochDay: 999, lastEpochDay: 1 }),
      );
    store(ids[0], 1);
    store(ids[1], 21);
    const m = readWorkspace(100);
    expect(m.sections.find((s) => s.slug === "02-hardware")!.checks).toEqual({
      total: ids.length,
      tried: 2,
      retained: 1,
    });
    expect(m.sections.find((s) => s.slug === "01-foundations")!.checks.tried).toBe(0);
    // Reading alone completes a section and tries nothing.
    localStorage.setItem("qc:section:01-foundations", "1");
    const read = readWorkspace(100).sections.find((s) => s.slug === "01-foundations")!;
    expect(read.done).toBe(true);
    expect(read.checks.tried).toBe(0);
  });

  it("counts a circuit check answered wrong as tried, and carries the chapters read", () => {
    const ids = sectionCheckIds("01-foundations");
    const circuit = ids.find((id) => id.startsWith("challenge:"))!;
    localStorage.setItem("ql-tried:anon", JSON.stringify([circuit]));
    localStorage.setItem("ql-total:01-foundations", "12");
    localStorage.setItem("ql-read:01-foundations", "0,3");
    const section = readWorkspace(100).sections.find((s) => s.slug === "01-foundations")!;
    expect(section.checks).toEqual({ total: ids.length, tried: 1, retained: 0 });
    expect(section.chaptersRead).toBe(2);
    expect(readWorkspace(100).sections.find((s) => s.slug === "02-hardware")!.chaptersRead).toBe(0);
  });

  it("builds a Lab launcher href that resolves to a real manifest notebook path", () => {
    const m = readWorkspace(100);
    const foundations = m.sections.find((s) => s.slug === "01-foundations")!;
    const nb = foundations.runnable.find((n) => n.filename === "01-first-circuit.ipynb")!;
    // The exact route NotebookLink builds — path-encoded dirName/notebooks/filename.
    expect(nb.href).toBe(
      "/lab/lab/index.html?path=01-foundations%2Fnotebooks%2F01-first-circuit.ipynb",
    );
    expect(nb.index).toBe("01");
    expect(nb.label).toBe("first circuit");
    // 06-hybrid-jobs lists the five notebooks that run against the simulated job.
    // 05 (openfermion) and 06 (pennylane) are local-only and must not appear.
    const hybrid = m.sections.find((s) => s.slug === "06-hybrid-jobs")!.runnable;
    expect(hybrid.map((n) => n.index)).toEqual(["01", "02", "03", "04", "07"]);
  });

  it("reflects graded cards and a completed section", () => {
    // A due card (graded day 0, read at day 5).
    gradeCard("challenge:bell", "again", 0);
    setCardContent("challenge:bell", { prompt: "Build a Bell pair", answer: "", kind: "challenge" });
    setSectionComplete("00-prereqs", true);

    const today = 5;
    const m = readWorkspace(today);
    expect(m.due).toBe(1);
    expect(m.dueKinds).toEqual([{ kind: "challenge", label: "Circuit challenge", count: 1 }]);
    expect(m.valve.kind).toBe("review");
    expect(m.sectionsDone).toBe(1);
    expect(m.sections.find((s) => s.slug === "00-prereqs")?.done).toBe(true);
  });
});

describe("readWorkspace — module names follow the reader's language", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the manifest's English titles for an English reader", () => {
    const m = readWorkspace(100);
    expect(m.sections.map((s) => s.title)).toEqual(getSections().map((s) => s.title));
  });

  it("names every module in Spanish under the Spanish interface", () => {
    localStorage.setItem("qc:locale", "es");
    const m = readWorkspace(100);
    const english = getSections().map((s) => s.title);
    const spanish = m.sections.map((s) => s.title);
    expect(spanish).toHaveLength(english.length);
    // Every one of them translated: none falls back to the manifest title.
    spanish.forEach((title, i) => expect(title).not.toBe(english[i]));
    expect(m.sections.find((s) => s.slug === "02-hardware")?.title).toBe(
      "Hardware cuántico en Amazon Braket",
    );
  });

  it("writes the Continue button wholly in Spanish", () => {
    localStorage.setItem("qc:locale", "es");
    // Something tracked and nothing due, with the first two modules done, so the
    // one action is "continue" into the third.
    gradeCard("challenge:bell", "good", 0);
    const [first, second, third] = getSections();
    setSectionComplete(first.slug, true);
    setSectionComplete(second.slug, true);
    const m = readWorkspace(0);
    expect(m.valve.kind).toBe("continue");
    expect(m.valve.href).toBe(`/learn/${third.slug}`);
    // "Continuar con": a bare "Continuar <noun phrase>" is not Spanish.
    expect(m.valve.cta).toBe("Continuar con Fundamentos de computación cuántica");
    expect(m.valve.cta).not.toContain(third.title);
  });

  it("continues the lesson last opened, as the home page does, not the first unfinished one", () => {
    gradeCard("challenge:bell", "good", 0);
    localStorage.setItem("ql-last", "03-algorithms");
    localStorage.setItem("ql-total:03-algorithms", "9");
    expect(readWorkspace(0).valve.href).toBe("/learn/03-algorithms");
  });

  it("sends a reader with cards and no lesson started to where to start, as /review does", () => {
    gradeCard("challenge:bell", "good", 0);
    const { valve } = readWorkspace(0);
    expect(valve.kind).toBe("start");
    expect(valve.href).toBe("/#where-to-start");
    expect(valve.headline).toMatch(/^Nothing is due\. Next Rep in /);
  });

  it("takes the language it is handed over the saved one", () => {
    localStorage.setItem("qc:locale", "es");
    const m = readWorkspace(100, "en");
    expect(m.sections.map((s) => s.title)).toEqual(getSections().map((s) => s.title));
  });
});
