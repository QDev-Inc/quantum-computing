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

  it("should render a link element", () => {
    render(<NotebookLink {...defaultProps} />);
    expect(screen.getByRole("link")).toBeInTheDocument();
  });

  it("should construct the GitHub URL using the canonical repo when env is not set", () => {
    render(<NotebookLink {...defaultProps} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/QDev-Inc/quantum-computing/blob/main/01-foundations/notebooks/01-first-circuit.ipynb"
    );
  });

  it("should construct the GitHub URL using the NEXT_PUBLIC_GITHUB_REPO env var when set", () => {
    process.env.NEXT_PUBLIC_GITHUB_REPO = "https://github.com/custom-org/custom-repo";
    render(<NotebookLink {...defaultProps} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/custom-org/custom-repo/blob/main/01-foundations/notebooks/01-first-circuit.ipynb"
    );
  });

  it("should open links in a new tab", () => {
    render(<NotebookLink {...defaultProps} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("should have noopener noreferrer for security", () => {
    render(<NotebookLink {...defaultProps} />);
    const link = screen.getByRole("link");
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
    const link = screen.getByRole("link");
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
});
