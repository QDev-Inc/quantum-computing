/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { Lab } from "@/components/workspace/lab";
import { notebookHref } from "@/lib/manifest";
import type { WorkspaceSection } from "@/lib/workspace";

// The workspace's per-notebook "Open" links go to the same lab URL as the
// lesson's notebook card, so on a phone they must make the same click-time
// switch to the single-document Notebook app. Without it they opened the full
// lab, where the notebook is about 50px wide at 390px.

const section: WorkspaceSection = {
  slug: "01-foundations",
  dirName: "01-foundations",
  title: "Quantum Foundations",
  index: 1,
  notebookCount: 1,
  runnableCount: 1,
  done: false,
  runnable: [
    {
      filename: "01-first-circuit.ipynb",
      index: "01",
      label: "first circuit",
      href: notebookHref("01-foundations", "01-first-circuit.ipynb"),
    },
  ],
};

const nbPath = encodeURIComponent("01-foundations/notebooks/01-first-circuit.ipynb");

function setNarrow(narrow: boolean) {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: narrow && query.includes("max-width: 767"),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })) as unknown as typeof window.matchMedia;
}

// jsdom does not navigate; keep the click from trying.
function click(el: HTMLElement) {
  el.addEventListener("click", (e) => e.preventDefault(), { once: true });
  fireEvent.click(el);
}

describe("Lab notebook links", () => {
  it("opens the single-document Notebook app below 768px", () => {
    setNarrow(true);
    render(<Lab sections={[section]} runnableTotal={1} />);
    const open = screen.getByRole("link", { name: /open first circuit/i });
    // The markup carries the lab URL until the click.
    expect(open).toHaveAttribute("href", `/lab/lab/index.html?path=${nbPath}`);
    click(open);
    expect(open).toHaveAttribute("href", `/lab/notebooks/index.html?path=${nbPath}`);
  });

  it("keeps the full lab on a wider screen", () => {
    setNarrow(false);
    render(<Lab sections={[section]} runnableTotal={1} />);
    const open = screen.getByRole("link", { name: /open first circuit/i });
    click(open);
    expect(open).toHaveAttribute("href", `/lab/lab/index.html?path=${nbPath}`);
  });
});
