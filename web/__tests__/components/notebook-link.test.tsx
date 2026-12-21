/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { NotebookLink } from "@/components/notebook-link";

describe("NotebookLink", () => {
  const defaultProps = {
    filename: "01-first-circuit.ipynb",
    sectionDir: "01-foundations",
  };

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_GITHUB_REPO;
  });

  it.each([false, true])("offers the .ipynb file itself as a download (runnable: %s)", (browserRunnable) => {
    render(<NotebookLink {...defaultProps} browserRunnable={browserRunnable} title="Your first circuit" />);
    const link = screen.getByRole("link", { name: "Download Your first circuit as a notebook file" });
    expect(link).toHaveAttribute("href", "/lab/files/01-foundations/notebooks/01-first-circuit.ipynb");
    expect(link).toHaveAttribute("download", "01-first-circuit.ipynb");
    expect(link).toHaveTextContent("Download .ipynb");
  });

  it("should render a link element", () => {
    render(<NotebookLink {...defaultProps} />);
    expect(screen.getByRole("link", { name: /github/i })).toBeInTheDocument();
  });

  it("should construct the GitHub URL using the canonical repo when env is not set", () => {
    render(<NotebookLink {...defaultProps} />);
    const link = screen.getByRole("link", { name: /github/i });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/QDev-Inc/quantum-computing/blob/main/01-foundations/notebooks/01-first-circuit.ipynb"
    );
  });

  it("should construct the GitHub URL using the NEXT_PUBLIC_GITHUB_REPO env var when set", () => {
    process.env.NEXT_PUBLIC_GITHUB_REPO = "https://github.com/custom-org/custom-repo";
    render(<NotebookLink {...defaultProps} />);
    const link = screen.getByRole("link", { name: /github/i });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/custom-org/custom-repo/blob/main/01-foundations/notebooks/01-first-circuit.ipynb"
    );
  });

  it("should open links in a new tab", () => {
    render(<NotebookLink {...defaultProps} />);
    const link = screen.getByRole("link", { name: /github/i });
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("should have noopener noreferrer for security", () => {
    render(<NotebookLink {...defaultProps} />);
    const link = screen.getByRole("link", { name: /github/i });
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("falls back to a label from the filename when no title is known", () => {
    render(<NotebookLink {...defaultProps} />);
    // "01-first-circuit.ipynb" -> strips .ipynb, strips leading digits and dash, replaces dashes with spaces
    expect(screen.getByText("first circuit")).toBeInTheDocument();
  });

  it("titles the card with the notebook's own H1, in full", () => {
    render(
      <NotebookLink
        filename="03-probability-and-measurement.ipynb"
        sectionDir="00-prereqs"
        title="Probability and Measurement (No Quantum Yet)"
        browserRunnable
      />
    );
    const title = screen.getByText("Probability and Measurement (No Quantum Yet)");
    // Wraps instead of truncating: the old card cut titles to "Grovers Se…",
    // and to two letters in Spanish.
    expect(title).not.toHaveClass("truncate");
    expect(title.className).not.toMatch(/line-clamp|capitalize/);
  });

  it("puts the actions on their own row, apart from the title", () => {
    render(<NotebookLink {...defaultProps} title="Your First Quantum Circuit" browserRunnable />);
    const title = screen.getByText("Your First Quantum Circuit");
    const run = screen.getByRole("link", { name: /run in browser/i });
    // Neither contains the other, and they do not share a flex row.
    expect(title.parentElement!.contains(run)).toBe(false);
    expect(run.parentElement!.contains(title)).toBe(false);
  });

  it("should display the raw filename below the label", () => {
    render(<NotebookLink {...defaultProps} />);
    expect(screen.getByText("01-first-circuit.ipynb")).toBeInTheDocument();
  });

  it("should handle filenames with multiple dashes in the name", () => {
    render(<NotebookLink filename="03-multi-qubit-gates.ipynb" sectionDir="01-foundations" />);
    expect(screen.getByText("multi qubit gates")).toBeInTheDocument();
  });

  it("should construct the path using the sectionDir prop", () => {
    render(<NotebookLink filename="01-data-encoding.ipynb" sectionDir="04-quantum-ml" />);
    const link = screen.getByRole("link", { name: /github/i });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/QDev-Inc/quantum-computing/blob/main/04-quantum-ml/notebooks/01-data-encoding.ipynb"
    );
  });

  it("renders a real Run link for a browser-runnable notebook", () => {
    render(<NotebookLink {...defaultProps} title="Your First Quantum Circuit" browserRunnable />);
    // The accessible name starts with the visible label (WCAG 2.5.3, label in
    // name) and then names the notebook.
    const run = screen.getByRole("link", { name: "Run in browser: Your First Quantum Circuit" });
    expect(run).toHaveTextContent(/^Run in browser$/);
    expect(run).toHaveAttribute(
      "href",
      `/lab/lab/index.html?path=${encodeURIComponent("01-foundations/notebooks/01-first-circuit.ipynb")}`
    );
  });

  it("says in words that a runnable notebook runs in the browser (no PYODIDE chip)", () => {
    render(<NotebookLink {...defaultProps} browserRunnable />);
    expect(screen.getByText("Runs in your browser")).toBeVisible();
    expect(screen.queryByText(/pyodide/i)).not.toBeInTheDocument();
  });

  describe("on a phone", () => {
    const setNarrow = (narrow: boolean) => {
      window.matchMedia = jest.fn().mockImplementation((query: string) => ({
        matches: narrow && query.includes("max-width: 767"),
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })) as unknown as typeof window.matchMedia;
    };
    // jsdom does not navigate; keep the click from trying.
    const click = (el: HTMLElement) => {
      el.addEventListener("click", (e) => e.preventDefault(), { once: true });
      fireEvent.click(el);
    };
    const nbPath = encodeURIComponent("01-foundations/notebooks/01-first-circuit.ipynb");

    it("opens the single-document Notebook app below 768px", () => {
      setNarrow(true);
      render(<NotebookLink {...defaultProps} browserRunnable />);
      const run = screen.getByRole("link", { name: /run in browser/i });
      // The markup carries the lab URL until the click.
      expect(run).toHaveAttribute("href", `/lab/lab/index.html?path=${nbPath}`);
      click(run);
      expect(run).toHaveAttribute("href", `/lab/notebooks/index.html?path=${nbPath}`);
    });

    it("keeps the full lab, with its file browser, on a wider screen", () => {
      setNarrow(false);
      render(<NotebookLink {...defaultProps} browserRunnable />);
      const run = screen.getByRole("link", { name: /run in browser/i });
      click(run);
      expect(run).toHaveAttribute("href", `/lab/lab/index.html?path=${nbPath}`);
    });
  });

  it("shows why a notebook cannot run here as visible text, with a real next step", () => {
    render(<NotebookLink {...defaultProps} />);
    // The reason used to live only in a hover title on a grey, inert
    // "Run in browser" span, which touch and screen-reader users never get.
    const reason = screen.getByText(/needs the full Python setup/i);
    expect(reason).toBeVisible();
    expect(reason).not.toHaveAttribute("title");
    expect(screen.queryByText("Run in browser")).not.toBeInTheDocument();
    const open = screen.getByRole("link", { name: /^open on github/i });
    expect(open).toHaveTextContent("Open on GitHub");
  });

  it("gives a reason that is true for every non-runnable notebook", () => {
    // Some non-runnable notebooks need AWS, but 04-quantum-ml/04-pennylane-braket
    // and 05-quantum-chemistry/04-vqe-lih touch no AWS at all: PennyLane simply
    // cannot install under Pyodide. The card has no per-notebook reason, so its
    // one sentence must not claim a cause it cannot know.
    render(<NotebookLink filename="04-vqe-lih.ipynb" sectionDir="05-quantum-chemistry" />);
    const reason = screen.getByText(/needs the full Python setup/i);
    expect(reason).not.toHaveTextContent(/AWS/i);
    expect(reason).not.toHaveTextContent(/Braket/i);
    expect(reason).not.toHaveTextContent(/hardware/i);
    // …and it must still SAY something actionable, not just go quiet.
    expect(reason).toHaveTextContent(/your own machine/i);
  });

  describe("what the lab has saved", () => {
    const runnable = { ...defaultProps, title: "Your First Quantum Circuit", browserRunnable: true };
    const marks = (container: HTMLElement) =>
      [...container.querySelectorAll("[data-passed]")].map((el) => el.getAttribute("data-passed"));

    it("shows nothing about saved work until it has been read", () => {
      const { container } = render(<NotebookLink {...runnable} />);
      expect(container.querySelector("[data-saved-copy]")).toBeNull();
      expect(screen.queryByText(/passed/)).not.toBeInTheDocument();
    });

    it("draws one square per exercise, filled for each that passed, with the count in words", () => {
      const { container } = render(
        <NotebookLink
          {...runnable}
          status={{ exercises: 3, copy: "current", passed: [true, false, true] }}
        />,
      );
      expect(screen.getByText("Exercises 2 of 3 passed")).toBeVisible();
      expect(marks(container)).toEqual(["true", "false", "true"]);
      const [filled, hollow] = container.querySelectorAll("[data-passed]");
      // Form, not hue: the same ink, filled or hollow.
      expect(filled.className).toContain("bg-(--text-primary)");
      expect(hollow.className).toContain("bg-transparent");
      expect(hollow.className).toContain("border-(--text-primary)");
      // The squares are decoration; the sentence carries the meaning.
      expect(filled.parentElement).toHaveAttribute("aria-hidden", "true");
    });

    it("shows hollow squares for a notebook with nothing saved yet", () => {
      const { container } = render(
        <NotebookLink {...runnable} status={{ exercises: 2, copy: "none", passed: [false, false] }} />,
      );
      expect(screen.getByText("Exercises 0 of 2 passed")).toBeVisible();
      expect(marks(container)).toEqual(["false", "false"]);
      expect(container.firstElementChild).not.toHaveClass("border-dashed");
    });

    it("marks an older saved copy with a dashed outline, a label and the reset steps", () => {
      const { container } = render(
        <NotebookLink {...runnable} status={{ exercises: 2, copy: "older", passed: [false, false] }} />,
      );
      const card = container.firstElementChild!;
      expect(card).toHaveAttribute("data-saved-copy", "older");
      expect(card).toHaveClass("border-dashed");
      expect(screen.getByText("You have an older saved copy")).toBeVisible();
      expect(
        screen.getByText(/right-click the file in the lab's file browser and choose Delete/),
      ).toBeVisible();
      // A touch screen has no right-click.
      expect(screen.getByText(/On a touch screen, press and hold the file instead/)).toBeVisible();
      // Its results are not shown: the exercises may have changed since.
      expect(marks(container)).toEqual([]);
      expect(screen.queryByText(/passed/)).not.toBeInTheDocument();
    });

    it("links an older copy to the full lab, where the file browser is, on any screen", () => {
      window.matchMedia = jest.fn().mockImplementation((query: string) => ({
        matches: query.includes("max-width: 767"),
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })) as unknown as typeof window.matchMedia;
      render(
        <NotebookLink {...runnable} status={{ exercises: 2, copy: "older", passed: [false, false] }} />,
      );
      // Named for its notebook: a lesson can show several older copies.
      const open = screen.getByRole("link", {
        name: "Open the lab's file browser: Your First Quantum Circuit",
      });
      expect(open).toHaveTextContent("Open the lab's file browser");
      open.addEventListener("click", (e) => e.preventDefault(), { once: true });
      fireEvent.click(open);
      expect(open).toHaveAttribute(
        "href",
        `/lab/lab/index.html?path=${encodeURIComponent("01-foundations/notebooks/01-first-circuit.ipynb")}`,
      );
    });

    it("says nothing for a notebook with no exercises", () => {
      const { container } = render(
        <NotebookLink {...runnable} status={{ exercises: 0, copy: "current", passed: [] }} />,
      );
      expect(screen.queryByText(/passed/)).not.toBeInTheDocument();
      expect(marks(container)).toEqual([]);
    });

    it("ignores a status on a notebook that does not run in the browser", () => {
      const { container } = render(
        <NotebookLink
          {...defaultProps}
          status={{ exercises: 2, copy: "older", passed: [false, false] }}
        />,
      );
      expect(container.querySelector("[data-saved-copy]")).toBeNull();
      expect(screen.queryByText("You have an older saved copy")).not.toBeInTheDocument();
    });
  });
});
