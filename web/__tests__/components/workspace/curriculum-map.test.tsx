/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { CurriculumMap } from "@/components/workspace/curriculum-map";
import { LocaleProvider } from "@/i18n";
import type { WorkspaceSection } from "@/lib/workspace";

// A row's accessible name is its title and its status. The status word was
// hardcoded English ("open" / "done") beside a Spanish title and a Spanish
// visible status, so the name was in two languages and did not contain the
// text the row shows.

const row = (over: Partial<WorkspaceSection>): WorkspaceSection => ({
  slug: "01-foundations",
  dirName: "01-foundations",
  title: "Fundamentos de computación cuántica",
  index: 2,
  notebookCount: 5,
  runnableCount: 5,
  done: false,
  runnable: [],
  ...over,
});

function renderMap(locale: "en" | "es", sections: WorkspaceSection[]) {
  localStorage.setItem("qc:locale", locale);
  return render(
    <LocaleProvider>
      <CurriculumMap sections={sections} sectionsDone={sections.filter((s) => s.done).length} />
    </LocaleProvider>,
  );
}

afterEach(() => localStorage.clear());

describe("CurriculumMap row names", () => {
  it("names the status in Spanish, with the word the row shows", () => {
    renderMap("es", [
      row({}),
      row({ slug: "02-hardware", title: "Hardware cuántico en Amazon Braket", index: 3, done: true }),
    ]);
    const open = screen.getByRole("link", { name: "Fundamentos de computación cuántica — Abrir" });
    expect(open).toHaveTextContent("Abrir");
    const done = screen.getByRole("link", { name: "Hardware cuántico en Amazon Braket — completada" });
    expect(done).toHaveTextContent("completada");
    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("aria-label")).not.toMatch(/— (open|done)$/);
    }
  });

  it("names the status in English with the row's own words", () => {
    renderMap("en", [
      row({ title: "Quantum Computing Foundations" }),
      row({ slug: "02-hardware", title: "Quantum Hardware on Amazon Braket", index: 3, done: true }),
    ]);
    const open = screen.getByRole("link", { name: "Quantum Computing Foundations — Open" });
    const done = screen.getByRole("link", { name: "Quantum Hardware on Amazon Braket — completed" });
    // Label in Name: the status in the name is the status on screen.
    expect(open).toHaveTextContent("Open");
    expect(done).toHaveTextContent("completed");
  });
});
