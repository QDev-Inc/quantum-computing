/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ReviewDashboard } from "@/components/review-dashboard";
import { epochDay } from "@/lib/review-schedule";
import { LocaleProvider } from "@/i18n";

const today = epochDay(Date.now());

function seedCard(id: string, dueEpochDay: number) {
  localStorage.setItem(
    `qc:card:${id}`,
    JSON.stringify({ reps: 2, lapses: 0, stability: 6, difficulty: 5, dueEpochDay, lastEpochDay: today - 6 }),
  );
  localStorage.setItem(`qc:card-content:${id}`, JSON.stringify({ prompt: `Q ${id}`, answer: "A" }));
}
const longDate = (day: number, tag: string) =>
  new Intl.DateTimeFormat(tag, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(day * 86_400_000);
const next = () => document.querySelector<HTMLElement>("[data-review-next]")!;
const show = () =>
  render(
    <LocaleProvider>
      <ReviewDashboard />
    </LocaleProvider>,
  );

describe("/review when nothing is due", () => {
  beforeEach(() => localStorage.clear());

  it("sends someone with no cards and no lesson to find where to start", () => {
    show();
    expect(screen.getByText("No cards yet")).toBeInTheDocument();
    expect(within(next()).getByRole("link", { name: "Find where to start" })).toHaveAttribute("href", "/#where-to-start");
    expect(within(next()).getAllByRole("link")).toHaveLength(1);
  });

  it("sends someone with no cards back to the lesson they opened", () => {
    localStorage.setItem("ql-last", "00-prereqs");
    localStorage.setItem("ql-total:00-prereqs", "12");
    show();
    expect(within(next()).getByRole("link", { name: /^Continue: Prerequisites/ })).toHaveAttribute("href", "/learn/00-prereqs");
  });

  it("gives the next date, how many cards, the lesson, and a calendar reminder", () => {
    seedCard("a", today + 4);
    seedCard("b", today + 4);
    seedCard("c", today + 9);
    localStorage.setItem("ql-last", "01-foundations");
    localStorage.setItem("ql-total:01-foundations", "10");
    show();
    expect(next()).toHaveTextContent(`Next review: ${longDate(today + 4, "en-US")}, 2 cards.`);
    expect(within(next()).getByRole("link", { name: /^Continue: / })).toBeInTheDocument();
    const reminder = within(next()).getByRole("link", { name: "Add a reminder to my calendar" });
    expect(reminder).toHaveAttribute("download", expect.stringMatching(/^review-\d{4}-\d\d-\d\d\.ics$/));
    const file = decodeURIComponent(reminder.getAttribute("href")!);
    expect(file).toContain("2 cards are due for review.");
    expect(file).toContain("URL:https://learn.quantumdev.io/review");
  });

  it("says the same at the end of a session, outside the announced banner", () => {
    seedCard("a", today - 1);
    show();
    expect(next()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show answer" }));
    fireEvent.click(screen.getByRole("button", { name: "Good" }));
    expect(document.querySelector('[data-session="complete"]')).not.toBeNull();
    expect(next()).toHaveTextContent(/^Next review: .+, 1 card\./);
    expect(next().closest('[role="status"]')).toBeNull();
  });

  it("is in Spanish for a Spanish reader", () => {
    localStorage.setItem("qc:locale", "es");
    seedCard("a", today + 1);
    show();
    expect(next()).toHaveTextContent(`Próximo repaso: ${longDate(today + 1, "es-MX")}, 1 tarjeta.`);
    expect(within(next()).getByRole("link", { name: "Ver por dónde empezar" })).toHaveAttribute("href", "/es#where-to-start");
    expect(within(next()).getByRole("link", { name: "Añadir un recordatorio a mi calendario" })).toBeInTheDocument();
  });
});
