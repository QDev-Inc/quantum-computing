/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { ReviewDashboard } from "@/components/review-dashboard";
import { epochDay } from "@/lib/review-schedule";
import { dueQueue } from "@/lib/review-queue";
import { sectionCheckIds } from "@/lib/check-map";
import { getManifestSections } from "@/lib/manifest";

const today = () => epochDay(Date.now());

/** Seed a due recall card: `overdue` days late on an interval of `stability` days. */
function seed(id: string, overdue = 1, stability = 1) {
  localStorage.setItem(
    `qc:card:${id}`,
    JSON.stringify({
      reps: 2,
      lapses: 0,
      stability,
      difficulty: 5,
      dueEpochDay: today() - overdue,
      lastEpochDay: today() - overdue - stability,
    }),
  );
  localStorage.setItem(`qc:card-content:${id}`, JSON.stringify({ prompt: `Prompt ${id} .`, answer: `Answer ${id}` }));
}

/** Give a seeded card the chapter it was met in. */
function locate(id: string) {
  localStorage.setItem(
    `qc:card-content:${id}`,
    JSON.stringify({
      prompt: `Prompt ${id} .`,
      answer: `Answer ${id}`,
      href: "/learn/00-linear-algebra#matrices",
      chapter: "Matrices",
    }),
  );
}

const backlog = (n: number) => Array.from({ length: n }, (_, i) => `card-${String(i).padStart(2, "0")}`);

/** The card ids on the page, in the order shown. */
const shown = () =>
  screen
    .getAllByRole("listitem")
    .map((li) => /Prompt (\S+) \./.exec(li.textContent ?? "")?.[1])
    .filter((id): id is string => Boolean(id));

const status = () => document.querySelector("[data-review-page]")?.textContent;
const nextButton = () => document.querySelector<HTMLButtonElement>("[data-next-page]");

function answer(id: string, rating = "Good") {
  const item = screen.getByText(`Prompt ${id} .`).closest("li")!;
  fireEvent.click(within(item).getByRole("button", { name: "Show answer" }));
  fireEvent.click(within(item).getByRole("button", { name: rating }));
}

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = jest.fn();
});

describe("/review with a backlog", () => {
  it("shows fifteen of forty-five, says so, and labels the time as approximate", () => {
    backlog(45).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    expect(shown()).toHaveLength(15);
    expect(status()).toBe("45 due · showing 15 (about 5 min)");
    expect(nextButton()).toHaveTextContent("Next 15");
  });

  it("serves the cards most overdue for their interval first", () => {
    seed("late-long", 10, 60);
    seed("late-short", 3, 1);
    seed("late-mid", 6, 6);
    seed("due-today", 0, 1);
    render(<ReviewDashboard />);
    expect(shown()).toEqual(["late-short", "late-mid", "late-long", "due-today"]);
  });

  it("alternates sections where the storage order would run one lesson's cards together", () => {
    const [a, b] = getManifestSections().map((s) => sectionCheckIds(s.slug).slice(0, 3));
    [...a, ...b].forEach((id) => seed(id));
    render(<ReviewDashboard />);
    const order = shown();
    expect(order).toHaveLength(6);
    const from = (id: string) => (a.includes(id) ? "a" : "b");
    for (let i = 1; i < order.length; i++) expect(from(order[i])).not.toBe(from(order[i - 1]));
  });

  it("pages through the whole backlog: every card once, none dropped", () => {
    const ids = backlog(45);
    ids.forEach((id) => seed(id));
    render(<ReviewDashboard />);
    const seen: string[] = [];
    for (let page = 0; page < 3; page++) {
      const onPage = shown();
      seen.push(...onPage);
      onPage.forEach((id) => answer(id));
      if (page < 2) fireEvent.click(nextButton()!);
    }
    expect(seen).toHaveLength(45);
    expect([...seen].sort()).toEqual(ids);
    expect(nextButton()).toBeNull();
    // Every due card was reviewed, so the session is complete.
    expect(document.querySelector('[data-session="complete"]')).not.toBeNull();
  });

  it("serves the same order the queue gives, a page at a time", () => {
    const ids = backlog(40);
    ids.forEach((id, i) => seed(id, 1 + (i % 7), 1 + (i % 5)));
    const queue = dueQueue();
    render(<ReviewDashboard />);
    expect(shown()).toEqual(queue.slice(0, 15));
    fireEvent.click(nextButton()!);
    expect(shown()).toEqual(queue.slice(15, 30));
    expect(nextButton()).toHaveTextContent("Next 10");
    fireEvent.click(nextButton()!);
    expect(shown()).toEqual(queue.slice(30, 40));
  });

  it("brings back a card left unanswered after the rest, and only then", () => {
    const ids = backlog(20);
    ids.forEach((id) => seed(id));
    render(<ReviewDashboard />);
    const first = shown();
    const [skipped, ...answered] = first;
    answered.forEach((id) => answer(id));
    expect(status()).toBe("6 due · showing 1 (about 1 min)");
    expect(screen.getByText("Cards you leave unanswered come back after the rest.")).toBeInTheDocument();

    fireEvent.click(nextButton()!);
    const second = shown();
    expect(second).toHaveLength(5);
    expect(second).not.toContain(skipped);
    second.forEach((id) => answer(id));

    // Only the skipped card is still due. It is offered again, alone.
    expect(nextButton()).toHaveTextContent("Next 1");
    fireEvent.click(nextButton()!);
    expect(shown()).toEqual([skipped]);
    answer(skipped);
    expect(nextButton()).toBeNull();
    expect(document.querySelector('[data-session="complete"]')).not.toBeNull();
  });

  it("does not pull the next card in when one is answered", () => {
    backlog(20).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    const before = shown();
    answer(before[0]);
    expect(shown()).toEqual(before);
    expect(status()).toBe("19 due · showing 14 (about 5 min)");
  });

  it("says the page is done when it is, with more still due", () => {
    backlog(20).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    shown().forEach((id) => answer(id));
    expect(status()).toBe("5 due · this page is done");
    expect(nextButton()).toHaveTextContent("Next 5");
  });

  it("moves focus to the page's status line when the page turns", () => {
    backlog(20).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    fireEvent.click(nextButton()!);
    expect(document.activeElement).toBe(document.querySelector("[data-review-page]"));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
  });

  it("moves focus to the status line on a turn that serves as many cards again as the page it leaves", () => {
    // 20 due: skip five on page one, answer ten, answer the five on page two.
    // "Next 5" then serves the five skipped cards, starting where page two did.
    backlog(20).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    const first = shown();
    const skipped = first.slice(0, 5);
    first.slice(5).forEach((id) => answer(id));
    fireEvent.click(nextButton()!);
    shown().forEach((id) => answer(id));
    expect(nextButton()).toHaveTextContent("Next 5");
    (Element.prototype.scrollIntoView as jest.Mock).mockClear();
    nextButton()!.focus();
    fireEvent.click(nextButton()!);
    expect(shown()).toEqual(skipped);
    // The button is gone with the last page; focus is on the status line, not <body>.
    expect(nextButton()).toBeNull();
    expect(document.activeElement).toBe(document.querySelector("[data-review-page]"));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("moves focus on every turn of a backlog skimmed without answering", () => {
    backlog(45).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    const first = shown();
    for (let turn = 1; turn <= 3; turn++) {
      nextButton()!.focus();
      fireEvent.click(nextButton()!);
      expect(document.activeElement).toBe(document.querySelector("[data-review-page]"));
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(turn);
    }
    // The third turn serves page one again.
    expect(shown()).toEqual(first);
  });

  it("does not move focus or scroll until the page is turned", () => {
    backlog(20).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    answer(shown()[0]);
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(document.querySelector("[data-review-page]"));
  });

  it("counts a lapse on an earlier page when the session ends, and offers it for practice", () => {
    const ids = backlog(16);
    ids.forEach((id) => seed(id));
    render(<ReviewDashboard />);
    const first = shown();
    locate(first[0]);
    answer(first[0], "Again");
    // On its own page the forgotten card carries the link back to its chapter.
    expect(document.querySelectorAll("[data-reread]")).toHaveLength(1);
    first.slice(1).forEach((id) => answer(id));
    fireEvent.click(nextButton()!);
    shown().forEach((id) => answer(id));
    expect(document.querySelector('[data-session="revisit"]')).toHaveTextContent("Session done, 1 to revisit");
    const practice = document.querySelector(`[data-practice="${first[0]}"]`);
    expect(practice).not.toBeNull();
    // Its original is on an earlier page, so the practice copy carries the link.
    const links = document.querySelectorAll("[data-reread]");
    expect(links).toHaveLength(1);
    expect(practice).toContainElement(links[0] as HTMLElement);
    expect(links[0]).toHaveAttribute("href", "/learn/00-linear-algebra#matrices");
    expect(links[0]).toHaveTextContent("Re-read: Matrices");
  });

  it("gives the link once when the forgotten card's original is on the page", () => {
    backlog(3).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    const [first, ...rest] = shown();
    locate(first);
    answer(first, "Again");
    rest.forEach((id) => answer(id));
    expect(document.querySelector(`[data-practice="${first}"]`)).not.toBeNull();
    const links = document.querySelectorAll("[data-reread]");
    expect(links).toHaveLength(1);
    expect(links[0].closest("[data-practice]")).toBeNull();
  });

  it("shows no paging and only the time for a short list", () => {
    backlog(3).forEach((id) => seed(id));
    render(<ReviewDashboard />);
    expect(shown()).toHaveLength(3);
    expect(status()).toBe("about 1 min");
    expect(nextButton()).toBeNull();
  });
});
