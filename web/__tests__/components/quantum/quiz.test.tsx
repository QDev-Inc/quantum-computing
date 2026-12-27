/**
 * @jest-environment jsdom
 *
 * A quiz: each question marked by the site, a running count, and a result.
 * The marking itself is covered in review-card.test.tsx.
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Quiz, type QuizReviews } from "@/components/quantum/quiz";
import { quizCardId } from "@/lib/quiz-schema";
import { epochDay } from "@/lib/review-schedule";
import { wasPeeked } from "@/lib/review-peek";
import { getCardContent, getCardState } from "@/lib/review-store";
import { LocaleProvider, LOCALE_STORAGE_KEY } from "@/i18n";
import { dontKnow, pick, quizQuestion } from "../../_support/marked";

jest.mock("next/navigation", () => ({
  usePathname: () => "/learn/00-prereqs",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

const ids = Array.from({ length: 10 }, (_, i) => `q${i}`);
const chapterFor = (id: string) => `00-prereqs#chapter-${Number(id.slice(1)) % 5}`;
const source = (n: number, placement?: object) =>
  JSON.stringify({
    ...(placement ? { placement } : {}),
    questions: ids.slice(0, n).map((id) => quizQuestion(id, { review: chapterFor(id) })),
  });
const reviews: QuizReviews = Object.fromEntries(
  ids.map((id) => [id, { href: `/learn/${chapterFor(id)}`, chapter: `Chapter ${Number(id.slice(1)) % 5}` }]),
);
const placement = { pass: 7, next: "01-foundations" };

const row = (id: string) => screen.getByRole("group", { name: new RegExp(`Question ${id}\\?`) });
const progress = () => document.querySelector("[data-quiz-progress]")!.textContent;
const result = () => document.querySelector<HTMLElement>('[role="status"][data-quiz-result], [data-quiz] > [role="status"]')!;
const chapters = () => within(result()).queryAllByRole("link", { name: /^Re-read: / }).map((l) => l.textContent);
/** Answer `right` of `n` questions right, the first ones wrong. */
const answerAll = (n: number, right: number) =>
  ids.slice(0, n).forEach((id, i) => pick(row(id), i < n - right ? "Wrong one" : "Right one"));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/learn/00-prereqs");
});

describe("Quiz", () => {
  it("is a group under an h3, with each question a group named by its text", () => {
    render(<Quiz source={source(2)} />);
    expect(screen.getByRole("heading", { level: 3, name: "Quiz" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Quiz" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Quiz Question q1?" })).toBeInTheDocument();
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("02")).toBeInTheDocument();
  });

  it("offers no way to see every answer, to write one, or to rate one", () => {
    render(<Quiz source={source(2)} />);
    dontKnow(row("q0"));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /show all|show answer|^(again|hard|good|easy)$/i })).toBeNull();
  });

  it("counts answers and right ones as they come", () => {
    render(<Quiz source={source(3)} />);
    expect(progress()).toBe("0 of 3 answered, 0 right");
    pick(row("q0"), "Right one");
    pick(row("q1"), "Wrong one");
    expect(progress()).toBe("2 of 3 answered, 1 right");
    dontKnow(row("q2"));
    expect(progress()).toBe("3 of 3 answered, 1 right");
  });

  it("schedules each question under the quiz: prefix, alone", () => {
    render(<Quiz source={source(2)} />);
    pick(row("q0"), "Right one");
    expect(getCardState(quizCardId("q0"))!.reps).toBe(1);
    expect(getCardState(quizCardId("q1"))).toBeNull();
    // The chapter that teaches it goes with the card, not the one the quiz sits in.
    expect(getCardContent(quizCardId("q1"))).toMatchObject({ kind: "recall", href: "/learn/00-prereqs#chapter-1" });
  });

  it("has its result region from the start, and fills it on the last answer", () => {
    render(<Quiz source={source(2)} reviews={reviews} />);
    const region = result();
    expect(region).toBeEmptyDOMElement();
    pick(row("q0"), "Wrong one");
    expect(region).toBeEmptyDOMElement();
    pick(row("q1"), "Right one");
    expect(result()).toBe(region);
    expect(region).toHaveTextContent("1 of 2 right");
    expect(chapters()).toEqual(["Re-read: Chapter 0"]);
  });

  it("keeps the score of first answers when a missed question is tried again", () => {
    render(<Quiz source={source(2)} />);
    pick(row("q0"), "Wrong one");
    pick(row("q1"), "Right one");
    fireEvent.click(within(row("q0")).getByRole("button", { name: "Try again" }));
    expect(progress()).toBe("2 of 2 answered, 1 right");
    pick(row("q0"), "Right one");
    expect(result()).toHaveTextContent("1 of 2 right");
  });

  it("keeps its answers, count and result for a later visit", () => {
    const first = render(<Quiz source={source(2)} />);
    answerAll(2, 1);
    first.unmount();
    render(<Quiz source={source(2)} />);
    expect(progress()).toBe("2 of 2 answered, 1 right");
    expect(result()).toHaveTextContent("1 of 2 right");
  });

  it("starts again: clears its answers, moves to the first question, and leaves the schedule and other quizzes alone", () => {
    render(<Quiz source={source(2)} />);
    answerAll(2, 1);
    localStorage.setItem("ql-keep:anon:mark:quiz:other", "x");
    const schedule = ids.slice(0, 2).map((id) => localStorage.getItem(`qc:card:quiz:${id}`));
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(progress()).toBe("0 of 2 answered, 0 right");
    expect(result()).toBeEmptyDOMElement();
    expect(row("q0")).toContainElement(document.activeElement as HTMLElement);
    expect(ids.slice(0, 2).map((id) => localStorage.getItem(`qc:card:quiz:${id}`))).toEqual(schedule);
    expect(Object.keys(localStorage).filter((k) => k.startsWith("ql-keep:"))).toEqual(["ql-keep:anon:mark:quiz:other"]);
    answerAll(2, 2);
    expect(result()).toHaveTextContent("2 of 2 right");
  });

  it("shows an error card for a fence it cannot read", () => {
    render(<Quiz source={JSON.stringify({ questions: [{ id: "x", q: "q", a: "a" }] })} />);
    expect(screen.getByText(/quiz parse error/i)).toBeInTheDocument();
  });
});

describe("the placement quiz", () => {
  const nextLesson = () => within(result()).queryByRole("link", { name: "Start with Computing Foundations" });

  it("says what it takes until it is finished", () => {
    render(<Quiz source={source(10, placement)} reviews={reviews} />);
    const rule = "Get 7 of the 10 right and you can start at Computing Foundations. Answer them all to see your result.";
    expect(screen.getByText(rule)).toBeInTheDocument();
    answerAll(9, 9);
    expect(result()).toBeEmptyDOMElement();
    dontKnow(row("q9"));
    expect(screen.queryByText(rule)).toBeNull();
    expect(result()).toHaveTextContent("9 of 10 right");
  });

  it("at 6, does not send the learner on: it lists the chapters to read first, each once", () => {
    render(<Quiz source={source(10, placement)} reviews={reviews} />);
    answerAll(10, 6);
    expect(result()).toHaveAttribute("data-quiz-result", "read-first");
    expect(result()).toHaveTextContent("6 of 10 right");
    expect(result()).toHaveTextContent("Starting at Computing Foundations takes 7 of 10.");
    expect(result()).toHaveTextContent("Read these chapters first:");
    expect(nextLesson()).toBeNull();
    expect(chapters()).toEqual(["Re-read: Chapter 0", "Re-read: Chapter 1", "Re-read: Chapter 2", "Re-read: Chapter 3"]);
  });

  it("at 7, links to the next lesson, and still lists what was missed", () => {
    render(<Quiz source={source(10, placement)} reviews={reviews} />);
    answerAll(10, 7);
    expect(result()).toHaveAttribute("data-quiz-result", "pass");
    expect(result()).toHaveTextContent("You can start at Computing Foundations.");
    expect(nextLesson()).toHaveAttribute("href", "/learn/01-foundations");
    expect(chapters()).toHaveLength(3);
  });

  it("at 10, links to the next lesson and lists nothing", () => {
    render(<Quiz source={source(10, placement)} reviews={reviews} />);
    answerAll(10, 10);
    expect(nextLesson()).toBeInTheDocument();
    expect(chapters()).toEqual([]);
    expect(result()).not.toHaveTextContent(/chapters/);
  });

  it("is in Spanish for a Spanish reader", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    render(
      <LocaleProvider>
        <Quiz source={source(10, placement)} locale="es" />
      </LocaleProvider>,
    );
    expect(progress()).toBe("0 de 10 respondidas, 0 correctas");
    for (const id of ids) fireEvent.click(within(row(id)).getByRole("button", { name: "No lo sé" }));
    expect(result()).toHaveTextContent("0 de 10 correctas");
    expect(result()).toHaveTextContent("Lee antes estos capítulos:");
  });
});

it("withholds the kept answers and the score once the questions are due", () => {
  const first = render(<Quiz source={source(1)} />);
  answerAll(1, 1);
  first.unmount();
  const later = Date.now() + 40 * 86_400_000;
  const now = jest.spyOn(Date, "now").mockReturnValue(later);
  try {
    expect(getCardState("quiz:q0")!.dueEpochDay).toBeLessThan(epochDay(later));
    act(() => void render(<Quiz source={source(1)} />));
    expect(progress()).toBe("0 of 1 answered, 0 right");
    expect(screen.queryByText("Why q0.")).toBeNull();
  } finally {
    now.mockRestore();
  }
});

describe("a result from an earlier visit", () => {
  const last = () => document.querySelector<HTMLElement>("[data-quiz-last]");
  afterEach(() => jest.useRealTimers());

  it("is still there after the cards come due, in either language, and gives no answer away", () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 11, 27, 12), doNotFake: ["queueMicrotask"] });
    const { unmount } = render(<Quiz source={source(10, placement)} reviews={reviews} />);
    answerAll(10, 7);
    expect(last()).toBeNull();
    unmount();

    jest.setSystemTime(Date.UTC(2026, 11, 28, 12));
    const again = render(<Quiz source={source(10, placement)} reviews={reviews} />);
    expect(progress()).toBe("0 of 10 answered, 0 right");
    expect(last()).toHaveTextContent("Your last result");
    expect(last()).toHaveTextContent("7 of 10 right");
    expect(within(last()!).getByRole("link", { name: /^Start with / })).toHaveAttribute("href", "/learn/01-foundations");
    expect(within(last()!).getAllByRole("link", { name: /^Re-read: / })).toHaveLength(3);
    expect(last()!.textContent).not.toMatch(/Right one|Wrong one/);
    again.unmount();

    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    render(
      <LocaleProvider>
        <Quiz source={source(10, placement)} reviews={reviews} />
      </LocaleProvider>,
    );
    expect(last()).toHaveTextContent("7 de 10 correctas");
  });

  it("goes with Start again, and gives way to a new result", () => {
    const first = render(<Quiz source={source(3)} reviews={reviews} />);
    answerAll(3, 1);
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    first.unmount();
    render(<Quiz source={source(3)} reviews={reviews} />);
    expect(last()).toBeNull();
    answerAll(3, 3);
    expect(result()).toHaveTextContent("3 of 3 right");
    expect(last()).toBeNull();
  });

  it("is ignored once the quiz has other questions, or when it is not a result", () => {
    const first = render(<Quiz source={source(3)} reviews={reviews} />);
    answerAll(3, 1);
    first.unmount();
    const other = render(<Quiz source={source(4)} reviews={reviews} />);
    expect(last()).toBeNull();
    other.unmount();
    const key = Object.keys(localStorage).find((k) => k.includes(":quiz:q0") && k.startsWith("ql-keep:"))!;
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), missed: ["nope"] }));
    render(<Quiz source={source(3)} reviews={reviews} />);
    expect(last()).toBeNull();
  });

  describe("with a task", () => {
    const task = { minutes: 50, example: "### The reply\nDelete the last gate.\n\n| Before | After |\n|---|---|\n| 495 | 1,000 |" };
    const withTask = JSON.stringify({ ...JSON.parse(source(2)), task });

    it("opens one full reply only when every question has an answer, and hides it on Start again", () => {
      render(<Quiz source={withTask} />);
      expect(screen.getByRole("heading", { level: 3, name: "Applied task" })).toBeInTheDocument();
      pick(row("q0"), "Wrong one");
      expect(screen.queryByText("The reply")).toBeNull();
      pick(row("q1"), "Right one");
      const reply = document.querySelector<HTMLDetailsElement>("[data-worked-reply]")!;
      expect(reply.open).toBe(false);
      expect(within(reply).getByText("One full reply")).toBeInTheDocument();
      expect(within(reply).getByRole("heading", { level: 4, name: "The reply", hidden: true })).toBeInTheDocument();
      expect(within(reply).getByRole("cell", { name: "1,000", hidden: true })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Start again" }));
      expect(document.querySelector("[data-worked-reply]")).toBeNull();
    });

    it("offers the reply with the last result on a later visit", () => {
      const first = render(<Quiz source={withTask} />);
      answerAll(2, 2);
      first.unmount();
      render(<Quiz source={withTask} />);
      expect(document.querySelectorAll("[data-worked-reply]")).toHaveLength(1);
    });

    it("counts an answer given after opening the reply as assisted", () => {
      const first = render(<Quiz source={withTask} />);
      answerAll(2, 2);
      first.unmount();
      // Months later both cards are due, and the answers are withheld.
      jest.useFakeTimers({ now: Date.now() + 90 * 86_400_000 });
      try {
        render(<Quiz source={withTask} />);
        const reply = document.querySelector<HTMLDetailsElement>("[data-worked-reply]")!;
        expect(reply.closest('[role="status"]')).toBeNull();
        act(() => {
          reply.open = true;
          fireEvent(reply, new Event("toggle"));
        });
        expect(wasPeeked(quizCardId("q0"))).toBe(true);
        expect(wasPeeked(quizCardId("q1"))).toBe(true);
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
