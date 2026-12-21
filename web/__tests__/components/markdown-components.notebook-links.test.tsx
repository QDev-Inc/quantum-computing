/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { makeComponents } from "@/components/markdown-components";
import { NotebookAnchor } from "@/components/notebook-anchor";
import { LocaleProvider } from "@/i18n";

type AnyProps = Record<string, unknown> & { children?: React.ReactNode };
const components = makeComponents(new Map());
const A = components.a as (props: AnyProps) => React.ReactElement;
const Details = (components as Record<string, unknown>).details as (p: AnyProps) => React.ReactElement;
const Summary = (components as Record<string, unknown>).summary as (p: AnyProps) => React.ReactElement;

const nbPath = encodeURIComponent("03-algorithms/notebooks/03-qft.ipynb");
const labHref = `/lab/lab/index.html?path=${nbPath}`;

function setNarrow(narrow: boolean) {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: narrow && query.includes("max-width: 767"),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })) as unknown as typeof window.matchMedia;
}

describe("a lesson's link to one of its notebooks", () => {
  const node = { type: "element", tagName: "a", properties: { dataNotebookLink: "run" }, children: [] };

  it("renders through the client island that picks the app at click time", () => {
    const el = A({ node, href: labHref, target: "_blank", children: "x" });
    expect(el.type).toBe(NotebookAnchor);
  });

  it("opens the single-document app on a phone and the lab on a desktop", () => {
    setNarrow(true);
    const { unmount } = render(A({ node, href: labHref, target: "_blank", children: "notebooks/03-qft.ipynb" }));
    const link = screen.getByRole("link", { name: "notebooks/03-qft.ipynb" });
    link.addEventListener("click", (e) => e.preventDefault(), { once: true });
    fireEvent.click(link);
    expect(link).toHaveAttribute("href", `/lab/notebooks/index.html?path=${nbPath}`);
    unmount();

    setNarrow(false);
    render(A({ node, href: labHref, target: "_blank", children: "notebooks/03-qft.ipynb" }));
    const desk = screen.getByRole("link", { name: "notebooks/03-qft.ipynb" });
    desk.addEventListener("click", (e) => e.preventDefault(), { once: true });
    fireEvent.click(desk);
    expect(desk).toHaveAttribute("href", labHref);
  });

  // The notebooks are in English, and these links come before the cards in
  // reading order: a Spanish reader could open one without having seen the
  // note or a marked card.
  describe("for a reader in another language", () => {
    const github = { type: "element", tagName: "a", properties: { dataNotebookLink: "github" }, children: [] };
    const ghHref = "https://github.com/QDev-Inc/quantum-computing/blob/main/02-hardware/notebooks/04-quera-analog.ipynb";

    afterEach(() => localStorage.clear());

    function renderIn(locale: "en" | "es", el: React.ReactElement) {
      localStorage.setItem("qc:locale", locale);
      return render(<LocaleProvider>{el}</LocaleProvider>);
    }

    it("marks a link that runs in the browser EN, inside the link", () => {
      setNarrow(false);
      renderIn("es", A({ node, href: labHref, target: "_blank", children: <code>notebooks/03-qft.ipynb</code> }));
      const link = screen.getByRole("link");
      const badge = link.querySelector("[data-notebook-language='en']")!;
      expect(badge).toHaveClass("badge");
      expect(badge.querySelector("[aria-hidden='true']")).toHaveTextContent("EN");
      expect(link).toHaveAccessibleName("notebooks/03-qft.ipynb En inglés");
    });

    it("marks a link that opens on GitHub too, and leaves its address alone on a phone", () => {
      setNarrow(true);
      const el = A({ node: github, href: ghHref, target: "_blank", children: <code>notebooks/04-quera-analog.ipynb</code> });
      expect(el.type).toBe(NotebookAnchor);
      renderIn("es", el);
      const link = screen.getByRole("link");
      expect(link.querySelector("[data-notebook-language='en']")).not.toBeNull();
      link.addEventListener("click", (e) => e.preventDefault(), { once: true });
      fireEvent.click(link);
      expect(link).toHaveAttribute("href", ghHref);
    });

    it("shows no mark in English", () => {
      renderIn("en", A({ node, href: labHref, target: "_blank", children: <code>notebooks/03-qft.ipynb</code> }));
      const link = screen.getByRole("link");
      expect(link.querySelector("[data-notebook-language]")).toBeNull();
      expect(link).toHaveAccessibleName("notebooks/03-qft.ipynb");
    });
  });

  it("leaves every other link a plain anchor", () => {
    const plain = { type: "element", tagName: "a", properties: {}, children: [] };
    const el = A({ node: plain, href: "../00-prereqs/GUIDE.md", children: "x" });
    expect(el.type).toBe("a");
    expect((el.props as { href: string }).href).toBe("/learn/00-prereqs");
  });
});

describe("a folded passage", () => {
  it("is a native details element, closed until opened, with a focusable summary", () => {
    render(
      Details({
        children: (
          <>
            {Summary({ children: "Prefer your own machine?" })}
            <p>pip install numpy</p>
          </>
        ),
      })
    );
    const summary = screen.getByText("Prefer your own machine?");
    expect(summary.tagName).toBe("SUMMARY");
    const details = summary.closest("details")!;
    expect(details).not.toHaveAttribute("open");
    expect(summary).toHaveClass("focus-ring");
  });
});
