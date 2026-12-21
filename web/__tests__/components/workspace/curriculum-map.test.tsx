/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { CurriculumMap } from "@/components/workspace/curriculum-map";
import { LocaleProvider } from "@/i18n";
import type { WorkspaceSection } from "@/lib/workspace";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const section = (over: Partial<WorkspaceSection>): WorkspaceSection => ({
  slug: "01-foundations",
  dirName: "01-foundations",
  title: "Foundations",
  index: 1,
  notebookCount: 5,
  runnableCount: 5,
  done: false,
  chaptersRead: 0,
  checks: { total: 20, tried: 9, retained: 3 },
  runnable: [],
  ...over,
});

describe("CurriculumMap", () => {
  it("shows each section's checks beside its reading status", () => {
    render(<CurriculumMap sections={[section({ done: true })]} sectionsDone={1} />);
    const row = screen.getByRole("link");
    expect(row.querySelector("[data-section-checks]")).toHaveTextContent("checks 9/20 · retained 3");
    // Read, and said so: the count does not replace the status word.
    expect(row).toHaveTextContent(/completed/i);
    expect(row).toHaveAccessibleName("Foundations — completed. 9 of 20 checks tried, 3 retained");
  });

  it("counts a section that was read with nothing tried, and not one that has not been started", () => {
    const none = { total: 20, tried: 0, retained: 0 };
    const { unmount } = render(<CurriculumMap sections={[section({ done: true, checks: none })]} sectionsDone={1} />);
    expect(document.querySelector("[data-section-checks]")).toHaveTextContent("checks 0/20 · retained 0");
    unmount();
    render(<CurriculumMap sections={[section({ checks: none })]} sectionsDone={0} />);
    expect(document.querySelector("[data-section-checks]")).toBeNull();
    expect(document.querySelector("[data-checks-help]")).toBeNull();
  });

  it("counts a section with a chapter read and nothing tried, as the sidebar does", () => {
    const none = { total: 20, tried: 0, retained: 0 };
    render(<CurriculumMap sections={[section({ chaptersRead: 1, checks: none })]} sectionsDone={0} />);
    expect(document.querySelector("[data-section-checks]")).toHaveTextContent("checks 0/20 · retained 0");
  });

  it("explains the two words in plain sight, once, where a count is on show", () => {
    render(
      <CurriculumMap
        sections={[section({ done: true }), section({ slug: "02-hardware", title: "Hardware", done: true })]}
        sectionsDone={2}
      />,
    );
    const help = document.querySelectorAll("[data-checks-help]");
    expect(help).toHaveLength(1);
    expect(help[0]).toHaveTextContent(
      "Tried: you answered it and it was graded. Retained: its review interval has reached three weeks.",
    );
    expect(document.querySelector("[data-section-checks]")).not.toHaveAttribute("title");
  });

  it("shows no count for a section with no checks", () => {
    render(
      <CurriculumMap
        sections={[section({ checks: { total: 0, tried: 0, retained: 0 } })]}
        sectionsDone={0}
      />,
    );
    expect(document.querySelector("[data-section-checks]")).toBeNull();
    expect(screen.getByRole("link")).toHaveAccessibleName("Foundations — Open");
  });
});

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
  chaptersRead: 0,
  checks: { total: 0, tried: 0, retained: 0 },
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
