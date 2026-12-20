/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { LessonBody } from "@/components/lesson-body";
import { readNotebookStatuses, type NotebookStatus } from "@/lib/lab-saves";
import { LAB_READ_INTERVAL_MS } from "@/hooks/use-lab-notebooks";
import { LocaleProvider } from "@/i18n";
import type { NotebookEntry } from "@/lib/content";

// The shell's neighbours read progress and the section list; this suite is
// about the notebook section only.
jest.mock("@/components/section-progress", () => ({ SectionProgress: () => null }));
jest.mock("@/components/prev-next", () => ({ PrevNext: () => null }));
// The lab's storage is read through one function; each test says what it holds.
jest.mock("@/lib/lab-saves", () => ({ readNotebookStatuses: jest.fn(async () => null) }));
const readStatuses = readNotebookStatuses as jest.MockedFunction<typeof readNotebookStatuses>;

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

afterEach(() => {
  localStorage.clear();
  readStatuses.mockReset();
  readStatuses.mockResolvedValue(null);
});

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

describe("LessonBody exercise results", () => {
  const first: NotebookEntry = {
    filename: "01-first-circuit.ipynb",
    title: "Your First Quantum Circuit",
    browserRunnable: true,
  };
  const second: NotebookEntry = {
    filename: "02-single-qubit-gates.ipynb",
    title: "Single-Qubit Gates",
    browserRunnable: true,
  };
  const local: NotebookEntry = {
    filename: "04-vqe-lih.ipynb",
    title: "VQE for LiH",
    browserRunnable: false,
  };
  const LAG_EN = /^Exercise results show here after the lab saves your notebook/;
  const LAG_ES = /^Los resultados de los ejercicios aparecen aquí cuando el laboratorio guarda/;
  const saved = (statuses: Record<string, NotebookStatus>) => readStatuses.mockResolvedValue(statuses);

  it("asks only about the notebooks that run in the browser", async () => {
    renderBody([first, local, second]);
    await waitFor(() => expect(readStatuses).toHaveBeenCalled());
    expect(readStatuses).toHaveBeenCalledWith("01-foundations", [first.filename, second.filename], {
      refresh: false,
    });
  });

  it("puts each notebook's result on its own card", async () => {
    saved({
      [first.filename]: { exercises: 2, copy: "current", passed: [true, false] },
      [second.filename]: { exercises: 3, copy: "older", passed: [false, false, false] },
    });
    renderBody([first, second]);
    expect(await screen.findByText("Exercises 1 of 2 passed")).toBeVisible();
    expect(screen.getByText("You have an older saved copy")).toBeVisible();
    expect(document.querySelectorAll("[data-passed]")).toHaveLength(2);
  });

  it("says once, above the cards, that results wait for the lab to save", async () => {
    saved({ [first.filename]: { exercises: 2, copy: "none", passed: [false, false] } });
    renderBody([first, second]);
    const note = await screen.findByText(LAG_EN);
    expect(note).toHaveTextContent("every two minutes");
    expect(note).toHaveTextContent("Ctrl+S");
    // A phone has no Ctrl+S; the lab's toolbar has a Save button.
    expect(note).toHaveTextContent("the lab's Save button");
    expect(screen.getAllByText(LAG_EN)).toHaveLength(1);
  });

  it("says it in Spanish for a Spanish reader", async () => {
    saved({ [first.filename]: { exercises: 2, copy: "current", passed: [true, true] } });
    renderBody([first], "es");
    expect(await screen.findByText(LAG_ES)).toBeVisible();
    expect(screen.getByText("Ejercicios superados: 2 de 2")).toBeVisible();
  });

  it("shows neither squares nor the note when the site has no lab index", async () => {
    renderBody([first]);
    await waitFor(() => expect(readStatuses).toHaveBeenCalled());
    expect(screen.queryByText(LAG_EN)).not.toBeInTheDocument();
    expect(document.querySelector("[data-saved-copy]")).toBeNull();
  });

  it("reads again when the learner comes back from the lab's tab", async () => {
    saved({ [first.filename]: { exercises: 2, copy: "none", passed: [false, false] } });
    renderBody([first]);
    expect(await screen.findByText("Exercises 0 of 2 passed")).toBeVisible();
    saved({ [first.filename]: { exercises: 2, copy: "current", passed: [true, false] } });
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(await screen.findByText("Exercises 1 of 2 passed")).toBeVisible();
  });

  it("asks for the index again when the tab comes back, since a deploy may have changed it", async () => {
    saved({ [first.filename]: { exercises: 2, copy: "none", passed: [false, false] } });
    renderBody([first]);
    await screen.findByText("Exercises 0 of 2 passed");
    readStatuses.mockClear();
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(readStatuses).toHaveBeenCalled());
    expect(readStatuses).toHaveBeenLastCalledWith("01-foundations", [first.filename], { refresh: true });
  });

  describe("while the lesson stays in view", () => {
    const setVisibility = (state: "visible" | "hidden") => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    const tick = async (ms: number) => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
      cleanup();
      jest.useRealTimers();
      delete (document as { visibilityState?: unknown }).visibilityState;
    });

    it("shows a result once the lab's autosave lands, with no focus or visibility event", async () => {
      saved({ [first.filename]: { exercises: 2, copy: "none", passed: [false, false] } });
      renderBody([first]);
      await tick(0);
      expect(screen.getByText("Exercises 0 of 2 passed")).toBeVisible();

      // The lab, in another window, autosaves. Nothing tells this page.
      saved({ [first.filename]: { exercises: 2, copy: "current", passed: [true, false] } });
      await tick(LAB_READ_INTERVAL_MS - 1);
      expect(screen.getByText("Exercises 0 of 2 passed")).toBeVisible();
      await tick(1);
      expect(screen.getByText("Exercises 1 of 2 passed")).toBeVisible();
      // A routine read reuses the index it has.
      expect(readStatuses).toHaveBeenLastCalledWith("01-foundations", [first.filename], {
        refresh: false,
      });
    });

    it("reads well inside the two minutes the note names", () => {
      expect(LAB_READ_INTERVAL_MS).toBeLessThanOrEqual(20_000);
    });

    it("does not read while the tab is hidden, and reads at once when it is shown again", async () => {
      saved({ [first.filename]: { exercises: 2, copy: "none", passed: [false, false] } });
      renderBody([first]);
      await tick(0);
      act(() => setVisibility("hidden"));
      readStatuses.mockClear();
      await tick(LAB_READ_INTERVAL_MS * 5);
      expect(readStatuses).not.toHaveBeenCalled();

      saved({ [first.filename]: { exercises: 2, copy: "current", passed: [true, true] } });
      act(() => setVisibility("visible"));
      await tick(0);
      expect(screen.getByText("Exercises 2 of 2 passed")).toBeVisible();
      readStatuses.mockClear();
      await tick(LAB_READ_INTERVAL_MS);
      expect(readStatuses).toHaveBeenCalledTimes(1);
    });

    it("stops reading when the lesson is left", async () => {
      saved({ [first.filename]: { exercises: 2, copy: "none", passed: [false, false] } });
      renderBody([first]);
      await tick(0);
      cleanup();
      readStatuses.mockClear();
      await tick(LAB_READ_INTERVAL_MS * 3);
      expect(readStatuses).not.toHaveBeenCalled();
    });
  });

  it("does not read storage for a lesson with no browser notebooks", () => {
    renderBody([local]);
    expect(readStatuses).not.toHaveBeenCalled();
  });
});
