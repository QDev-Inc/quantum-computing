/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { cleanup, render, screen } from "@testing-library/react";
import { LessonBody } from "@/components/lesson-body";
import { LocaleProvider } from "@/i18n";
import type { NotebookEntry } from "@/lib/content";

// The shell's neighbours read progress and the section list; this suite is
// about the notebook section only.
jest.mock("@/components/section-progress", () => ({ SectionProgress: () => null }));
jest.mock("@/components/prev-next", () => ({ PrevNext: () => null }));

const EN = "Notebooks are easiest on a larger screen.";
const ES = "Los cuadernos se usan mejor en una pantalla más grande.";

function renderBody(notebooks: NotebookEntry[], locale: "en" | "es" = "en") {
  cleanup();
  localStorage.setItem("qc:locale", locale);
  return render(
    <LocaleProvider>
      <LessonBody
        slug="01-foundations"
        sectionDir="01-foundations"
        bodyEn={<p>English body</p>}
        bodyEs={<p>Cuerpo en español</p>}
        headingsEn={[]}
        headingsEs={[]}
        notebooks={notebooks}
      />
    </LocaleProvider>,
  );
}

afterEach(() => localStorage.clear());

describe("LessonBody larger-screen note", () => {
  const runnable: NotebookEntry = {
    filename: "01-first-circuit.ipynb",
    title: "Your First Quantum Circuit",
    browserRunnable: true,
  };
  const local: NotebookEntry = {
    filename: "04-vqe-lih.ipynb",
    title: "VQE for LiH",
    browserRunnable: false,
  };

  it("shows the note, on phones only, when a notebook runs in the browser", () => {
    renderBody([local, runnable]);
    const note = screen.getByText(EN);
    // Hidden from md (768px) up: the same breakpoint at which a notebook opens
    // in the full lab instead of the single-document app.
    expect(note).toHaveClass("md:hidden");
  });

  it("leaves the note out when nothing opens in the browser", () => {
    renderBody([local]);
    expect(screen.queryByText(EN)).not.toBeInTheDocument();
  });

  it("leaves the note out of a lesson with no notebooks", () => {
    renderBody([]);
    expect(screen.queryByText(EN)).not.toBeInTheDocument();
  });

  it("says it in Spanish on a Spanish page", () => {
    renderBody([runnable], "es");
    const note = screen.getByText(ES);
    expect(note).toHaveClass("md:hidden");
    expect(screen.queryByText(EN)).not.toBeInTheDocument();
  });
});
