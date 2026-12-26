/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { ContinueReading } from "@/components/welcome/continue-reading";
import { LocaleProvider } from "@/i18n";
import { noteLessonOpened } from "@/lib/chapter-store";
import { gradeCard } from "@/lib/review-store";
import { getSections } from "@/lib/sections";

jest.mock("next/link", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
      React.createElement("a", { href, ...rest }, children),
  };
});

const renderIt = () =>
  render(
    <LocaleProvider>
      <ContinueReading />
    </LocaleProvider>,
  );

beforeEach(() => window.localStorage.clear());

describe("ContinueReading", () => {
  it("shows nothing to a first-time visitor", () => {
    const { container } = renderIt();
    expect(container).toBeEmptyDOMElement();
  });

  it("takes a returning reader back to the lesson and the chapter they were in", () => {
    window.localStorage.setItem("ql-last", "01-foundations");
    window.localStorage.setItem("ql-total:01-foundations", "10");
    window.localStorage.setItem("ql-read:01-foundations", "0,1,2");
    renderIt();
    const link = screen.getByRole("link", { name: /^Continue: / });
    expect(link).toHaveAttribute("href", "/learn/01-foundations");
    expect(screen.getByText("Chapter 4 of 10")).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("offers the lesson to someone who left in the middle of its first chapter", () => {
    noteLessonOpened("00-prereqs");
    window.localStorage.setItem("ql-total:00-prereqs", "12");
    renderIt();
    expect(screen.getByRole("link", { name: /^Continue: Prerequisites/ })).toBeInTheDocument();
    expect(screen.getByText("Chapter 1 of 12")).toBeInTheDocument();
  });

  it("names the next lesson after a finished one, instead of offering it again", () => {
    window.localStorage.setItem("ql-last", "01-foundations");
    window.localStorage.setItem("ql-total:01-foundations", "2");
    window.localStorage.setItem("ql-read:01-foundations", "0,1");
    renderIt();
    expect(screen.queryByRole("link", { name: /read again/i })).toBeNull();
    expect(screen.getByRole("link", { name: /^Next: Quantum Hardware/ })).toHaveAttribute("href", "/learn/02-hardware");
  });

  it("puts due cards first, and keeps the lesson beside them", () => {
    window.localStorage.setItem("ql-last", "01-foundations");
    window.localStorage.setItem("ql-total:01-foundations", "10");
    gradeCard("a", "good", 0);
    gradeCard("b", "good", 0);
    renderIt();
    const links = screen.getAllByRole("link");
    expect(links[0]).toHaveAccessibleName("Review 2 due cards first");
    expect(links[0]).toHaveAttribute("href", "/review");
    expect(links[1]).toHaveAttribute("href", "/learn/01-foundations");
  });

  it("says so when every lesson is read, and leads to the reader's progress", () => {
    for (const s of getSections()) window.localStorage.setItem(`qc:section:${s.slug}`, "1");
    renderIt();
    expect(screen.getByText("Every lesson is read.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See your progress" })).toHaveAttribute("href", "/workspace");
  });

  it("ignores a remembered lesson that no longer exists", () => {
    window.localStorage.setItem("ql-last", "99-gone");
    window.localStorage.setItem("ql-total:99-gone", "4");
    const { container } = renderIt();
    expect(container).toBeEmptyDOMElement();
  });
});
