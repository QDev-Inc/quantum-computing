/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChaptersProvider, LessonChapter } from "@/components/lesson-chapters";
import { LocaleProvider } from "@/i18n";

const TITLES = ["The qubit", "Measurement", "Gates"];

function Lesson() {
  return (
    <LocaleProvider>
      <ChaptersProvider lesson="test-lesson">
        {TITLES.map((title, index) => (
          <LessonChapter key={title} index={index} total={TITLES.length} minutes={4} widgets={index} slug={`c${index}`} title={title}>
            <p>Body of {title}</p>
            <h3 id={`inside-${index}`}>Inside {title}</h3>
          </LessonChapter>
        ))}
      </ChaptersProvider>
    </LocaleProvider>
  );
}

const chapter = (index: number) => document.querySelector(`[data-chapter-index="${index}"]`)!;
const isOpen = (index: number) => chapter(index).getAttribute("data-open") === "true";
const openOnes = () => TITLES.map((_, i) => i).filter(isOpen);

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = "";
  Element.prototype.scrollIntoView = jest.fn();
});

describe("LessonChapter", () => {
  it("opens the first chapter and keeps the rest closed but in the document", () => {
    render(<Lesson />);
    expect(openOnes()).toEqual([0]);
    // A closed body stays searchable by the browser's find-in-page.
    expect(chapter(1).querySelector("[data-chapter-body]")).toHaveAttribute("hidden", "until-found");
    expect(screen.getByText("Body of Measurement")).toBeInTheDocument();
  });

  it("draws each heading as the control for its own body", () => {
    render(<Lesson />);
    const button = screen.getByRole("button", { name: /Measurement/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button.closest("h2")).toHaveAttribute("id", "c1");
    expect(document.getElementById(button.getAttribute("aria-controls")!)).toBe(
      chapter(1).querySelector("[data-chapter-body]"),
    );
  });

  it("lets a reader open several chapters and close them again", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    await user.click(screen.getByRole("button", { name: /Gates/ }));
    expect(openOnes()).toEqual([0, 2]);
    await user.click(screen.getByRole("button", { name: /The qubit/ }));
    expect(openOnes()).toEqual([2]);
  });

  it("marks a chapter read, closes it and opens the next on continue", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    await user.click(chapter(0).querySelector<HTMLElement>("[data-chapter-continue]")!);
    expect(openOnes()).toEqual([1]);
    expect(chapter(0).querySelector("[data-read]")).toHaveAttribute("data-read", "true");
    expect(document.querySelector("[data-chapters-read]")).toHaveTextContent("1 of 3");
    expect(window.localStorage.getItem("ql-read:test-lesson")).toBe("0");
  });

  it("marks the section complete when its last unread chapter is read", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("ql-read:test-lesson", "0,1");
    render(<Lesson />);
    expect(window.localStorage.getItem("qc:section:test-lesson")).toBeNull();
    await user.click(chapter(2).querySelector<HTMLElement>("[data-chapter-continue]")!);
    expect(window.localStorage.getItem("qc:section:test-lesson")).toBe("1");
  });

  it("records how many chapters the lesson has, for the sidebar and the home page", () => {
    render(<Lesson />);
    expect(window.localStorage.getItem("ql-total:test-lesson")).toBe("3");
  });

  it("opens a returning reader at the first chapter they have not read", () => {
    window.localStorage.setItem("ql-read:test-lesson", "0,1");
    render(<Lesson />);
    expect(openOnes()).toEqual([2]);
  });

  it("opens all and closes all", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    await user.click(screen.getByRole("button", { name: "Open all" }));
    expect(openOnes()).toEqual([0, 1, 2]);
    await user.click(screen.getByRole("button", { name: "Close all" }));
    expect(openOnes()).toEqual([]);
  });

  it("opens the chapter a link points into, alone, when the reader arrives by it", () => {
    window.location.hash = "#inside-2";
    render(<Lesson />);
    expect(openOnes()).toEqual([2]);
  });

  it("opens the chapter around a heading when the address changes", () => {
    render(<Lesson />);
    act(() => {
      window.location.hash = "#inside-1";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(openOnes()).toEqual([0, 1]);
  });

  it("opens a closed chapter when find-in-page lands inside it", () => {
    render(<Lesson />);
    act(() => {
      chapter(2).querySelector("[data-chapter-body]")!.dispatchEvent(new Event("beforematch"));
    });
    expect(openOnes()).toEqual([0, 2]);
  });

  it("renders open, with no controls, outside a lesson", () => {
    render(
      <LocaleProvider>
        <LessonChapter index={0} total={1} minutes={1} widgets={0} slug="solo" title="Solo">
          <p>Body</p>
        </LessonChapter>
      </LocaleProvider>,
    );
    expect(isOpen(0)).toBe(true);
    expect(document.querySelector("[data-chapter-continue]")).toBeNull();
  });
});
