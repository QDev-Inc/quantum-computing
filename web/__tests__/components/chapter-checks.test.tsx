/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChaptersProvider, LessonChapter } from "@/components/lesson-chapters";
import { LocaleProvider } from "@/i18n";
import { resetArrivalForTests } from "@/lib/lesson-position";
import { checkAnchorId, type ChapterCheck } from "@/lib/lesson-checks";
import { gradeCardIfDue, setCardContent } from "@/lib/review-store";
import { markPeeked } from "@/lib/review-peek";
import { markAttempted } from "@/lib/check-attempts";
import { isSectionComplete } from "@/lib/progress-store";

const QUIZ: ChapterCheck[] = [
  { id: "quiz:q1", anchor: "quiz:q1" },
  { id: "quiz:q2", anchor: "quiz:q1" },
];
const CHECKS: ChapterCheck[][] = [[{ id: "predict:p1", anchor: "predict:p1" }, ...QUIZ], [], [{ id: "card-1", anchor: "card-1" }]];

function Lesson() {
  return (
    <LocaleProvider>
      <ChaptersProvider lesson="test-lesson">
        {CHECKS.map((checks, index) => (
          <LessonChapter
            key={index}
            index={index}
            total={CHECKS.length}
            minutes={4}
            widgets={checks.length}
            checks={checks}
            slug={`c${index}`}
            title={`Chapter ${index}`}
          >
            <p>Body {index}</p>
            {checks.map((c) => (c.anchor === c.id ? <div key={c.id} id={checkAnchorId(c.id)} /> : null))}
          </LessonChapter>
        ))}
      </ChaptersProvider>
    </LocaleProvider>
  );
}

const chapter = (index: number) => document.querySelector<HTMLElement>(`[data-chapter-index="${index}"]`)!;
const squares = (index: number) =>
  [...chapter(index).querySelectorAll<HTMLElement>("[data-check]")].map((el) => el.dataset.tried === "true");
const count = (index: number) => chapter(index).querySelector("[data-checks-tried]")?.textContent;
const button = (index: number) => chapter(index).querySelector<HTMLElement>("[data-chapter-continue]")!;
const grade = (id: string, rating: "again" | "good" = "good") => act(() => void gradeCardIfDue(id, rating));

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = "";
  Element.prototype.scrollIntoView = jest.fn();
  window.scrollTo = jest.fn();
  resetArrivalForTests();
});

describe("a chapter's checks at its foot", () => {
  it("draws one hollow square per check and the count, before anything is tried", () => {
    render(<Lesson />);
    expect(squares(0)).toEqual([false, false, false]);
    expect(count(0)).toBe("0 of 3 checks tried");
    expect(count(2)).toBe("0 of 1 check tried");
  });

  it("shows nothing for a chapter with no checks", () => {
    render(<Lesson />);
    expect(chapter(1).querySelector("[data-chapter-checks]")).toBeNull();
  });

  it("fills a square when its check is graded, right or wrong", () => {
    render(<Lesson />);
    grade("predict:p1", "again");
    grade("quiz:q2");
    expect(squares(0)).toEqual([true, false, true]);
    expect(count(0)).toBe("2 of 3 checks tried");
  });

  it("fills a square for a circuit check answered wrong and never solved", () => {
    // Such a check has no schedule record: a circuit enters review when solved.
    render(<Lesson />);
    act(() => markAttempted("card-1"));
    expect(squares(2)).toEqual([true]);
    expect(count(2)).toBe("1 of 1 check tried");
    expect(button(2)).toHaveTextContent(/^Mark read$/); // the last chapter
    expect(chapter(2).querySelector('[data-check="card-1"]')).toHaveTextContent("Check 1, tried");
  });

  it("links each hollow square to its widget, and a quiz question to its quiz", () => {
    render(<Lesson />);
    const links = [...chapter(0).querySelectorAll<HTMLAnchorElement>("[data-check] a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["#check-predict-p1", "#check-quiz-q1", "#check-quiz-q1"]);
    expect(links[1]).toHaveAccessibleName("Check 2, not tried yet. Go to it");
    for (const a of links) expect(document.getElementById(a.getAttribute("href")!.slice(1))).not.toBeNull();
  });

  it("stops linking a square once its check is tried", () => {
    render(<Lesson />);
    grade("predict:p1");
    const first = chapter(0).querySelector('[data-check="predict:p1"]')!;
    expect(first.querySelector("a")).toBeNull();
    expect(first).toHaveTextContent("Check 1, tried");
  });

  it("follows a hollow square to its widget", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    await user.click(chapter(0).querySelector<HTMLAnchorElement>('[data-check="predict:p1"] a')!);
    const target = document.getElementById("check-predict-p1")!;
    expect((Element.prototype.scrollIntoView as jest.Mock).mock.instances).toContain(target);
  });

  it('words the button "Mark read" while a check is untried, and says more once all are tried', () => {
    render(<Lesson />);
    expect(button(0)).toHaveTextContent(/^Mark read$/);
    // A chapter with nothing to try keeps the wording it had.
    expect(button(1)).toHaveTextContent(/^Mark read and continue$/);
    grade("predict:p1");
    grade("quiz:q1");
    expect(button(0)).toHaveTextContent(/^Mark read$/);
    grade("quiz:q2");
    expect(button(0)).toHaveTextContent(/^Mark read and continue$/);
  });

  it("fills nothing when the chapter is read, a card's content is cached or an answer is shown", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    act(() => {
      setCardContent("predict:p1", { prompt: "p", answer: "a" });
      markPeeked("predict:p1");
    });
    await user.click(button(0));
    expect(squares(0)).toEqual([false, false, false]);
    expect(count(0)).toBe("0 of 3 checks tried");
  });

  it('keeps "complete" meaning read: every chapter marked read completes the section with no check tried', async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    for (const index of [0, 1, 2]) await user.click(button(index));
    expect(isSectionComplete("test-lesson")).toBe(true);
    expect(count(0)).toBe("0 of 3 checks tried");
  });

  it("speaks Spanish with the page", () => {
    window.localStorage.setItem("qc:locale", "es");
    render(<Lesson />);
    expect(screen.getAllByText("0 de 3 comprobaciones intentadas").length).toBe(1);
  });
});

describe("the pinned heading's height", () => {
  const original = globalThis.ResizeObserver;
  afterEach(() => {
    globalThis.ResizeObserver = original;
  });

  it("is published on the chapter, and follows the heading when a long title wraps", () => {
    const observers: Array<{ run: () => void; target: Element | null }> = [];
    globalThis.ResizeObserver = class {
      private entry: { run: () => void; target: Element | null };
      constructor(run: () => void) {
        this.entry = { run, target: null };
        observers.push(this.entry);
      }
      observe(target: Element) {
        this.entry.target = target;
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    let height = 66;
    const offsetHeight = jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => height);
    render(<Lesson />);
    expect(chapter(0).style.getPropertyValue("--chapter-head-h")).toBe("66px");
    const mine = observers.find((o) => o.target === chapter(0).querySelector("[data-chapter-heading]"))!;
    height = 96;
    act(() => mine.run());
    expect(chapter(0).style.getPropertyValue("--chapter-head-h")).toBe("96px");
    offsetHeight.mockRestore();
  });
});
