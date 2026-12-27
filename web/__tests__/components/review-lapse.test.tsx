/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ReviewDashboard } from "@/components/review-dashboard";
import { epochDay } from "@/lib/review-schedule";
import { pick, recallContent } from "../_support/marked";
import { getCardState } from "@/lib/review-store";

/**
 * What /review does when a card is forgotten: the banner counts what is left
 * to revisit, the card links back to its chapter, and a practice copy is
 * appended that cannot move the schedule.
 */

function seedDueCard(id: string, content: Record<string, unknown>) {
  const today = epochDay(Date.now());
  localStorage.setItem(
    `qc:card:${id}`,
    JSON.stringify({ reps: 4, lapses: 0, stability: 12, difficulty: 5, dueEpochDay: today, lastEpochDay: today - 12 })
  );
  localStorage.setItem(`qc:card-content:${id}`, JSON.stringify(content));
}

const recall = recallContent("c-1", {
  prompt: "What does CNOT do?",
  answer: "Flips the target when the control is 1.",
});
const qubit = recallContent("c-2", { prompt: "What is a qubit?", answer: "A two-level system." });
const located = {
  ...recall,
  href: "/learn/01-foundations#entanglement",
  chapter: "Entanglement",
};

const challengeSource = JSON.stringify({
  id: "lapse-live",
  prompt: "Prepare |+> on one qubit.",
  qubits: 1,
  target: { program: "H 0" },
  starter: "",
});
const challenge = {
  prompt: "Prepare |+> on one qubit.",
  answer: "One correct circuit: `H 0`",
  kind: "challenge",
  source: challengeSource,
  href: "/learn/01-foundations#superposition",
  chapter: "Superposition",
};

/** Answer the marked question inside `scope`. */
const answer = (scope: HTMLElement, right: boolean) => pick(scope, right ? "Right one" : "Wrong one");

const firstItem = () => screen.getAllByRole("listitem")[0];
const practice = (id: string) => document.querySelector<HTMLElement>(`[data-practice="${id}"]`);
const raw = (id: string) => localStorage.getItem(`qc:card:${id}`);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("a lapsed card on /review", () => {
  it("heads the banner with the count to revisit, on a dashed rule and with no check", async () => {
    seedDueCard("c-1", recall);
    seedDueCard("c-2", qubit);
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    const [first, second] = screen.getAllByRole("listitem");
    answer(first, false);
    // Still one due: the session is not done, so there is no banner yet.
    expect(document.querySelector("[data-session]")).toBeNull();
    expect(practice("c-1")).toBeNull();
    answer(second, true);

    const banner = document.querySelector<HTMLElement>('[data-session="revisit"]')!;
    expect(banner).toHaveTextContent("Session done, 1 to revisit");
    expect(banner.querySelector("svg")).toBeNull();
    expect(banner.className).toMatch(/border-dashed/);
    expect(screen.queryByText(/session complete/i)).not.toBeInTheDocument();

    // The lapsed card's own chip says so, dashed and without a check; the
    // card that passed keeps "Reviewed".
    const chips = screen.getAllByRole("listitem").map((li) => li.querySelector('[aria-hidden="true"] .rounded-chip')!);
    expect(chips[0]).toHaveTextContent("To revisit");
    expect(chips[0].className).toMatch(/border-dashed/);
    expect(chips[0].querySelector("svg")).toBeNull();
    expect(chips[1]).toHaveTextContent("Reviewed");
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Review item 1 of 2 — Recall, to revisit");
  });

  it("keeps the check and the old words when nothing lapsed", async () => {
    seedDueCard("c-1", recall);
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    answer(firstItem(), true);
    const banner = document.querySelector<HTMLElement>('[data-session="complete"]')!;
    expect(banner).toHaveTextContent(/session complete/i);
    expect(banner.querySelector("svg")).not.toBeNull();
    expect(document.querySelector("[data-practice]")).toBeNull();
    expect(document.querySelector("[data-reread]")).toBeNull();
  });

  it("links a lapsed card back to its chapter", async () => {
    seedDueCard("c-1", located);
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    expect(document.querySelector("[data-reread]")).toBeNull(); // not before it lapses
    answer(firstItem(), false);
    const link = screen.getByRole("link", { name: "Re-read: Entanglement" });
    expect(link).toHaveAttribute("href", "/learn/01-foundations#entanglement");
  });

  it("shows no link where no chapter was recorded, and none for a card that passed", async () => {
    seedDueCard("c-1", recall);
    seedDueCard("c-2", { ...located, prompt: "Second card?" });
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    const [first, second] = screen.getAllByRole("listitem");
    answer(first, false);
    answer(second, true);
    expect(document.querySelector("[data-reread]")).toBeNull();
  });

  it.each([
    ["another site", "https://example.com/learn/x"],
    ["a protocol-relative address", "//example.com/learn/x"],
    ["a script", "javascript:alert(1)"],
    ["a page outside the lessons", "/pricing"],
    ["a non-string", 7],
  ])("does not link to %s", async (_name, href) => {
    seedDueCard("c-1", { ...recall, href, chapter: "Entanglement" });
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    answer(firstItem(), false);
    expect(document.querySelector('[data-session="revisit"]')).not.toBeNull();
    // The only links are the page's own "what next" ones: nothing from the card.
    const fromCard = screen
      .queryAllByRole("link")
      .filter((link) => !link.closest("[data-review-next]"));
    expect(fromCard).toHaveLength(0);
    expect(document.querySelector("[data-reread]")).toBeNull();
  });

  it("names the lesson when the chapter's title was not recorded", async () => {
    seedDueCard("c-1", { ...recall, href: "/learn/01-foundations#entanglement" });
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    answer(firstItem(), false);
    expect(screen.getByRole("link", { name: "Re-read the lesson" })).toBeInTheDocument();
  });

  it("appends a practice copy at the end, marked by a hollow square", async () => {
    seedDueCard("c-1", recall);
    seedDueCard("c-2", qubit);
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    const [first, second] = screen.getAllByRole("listitem");
    answer(first, false);
    answer(second, true);

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    const copy = practice("c-1")!;
    expect(items[2]).toBe(copy);
    expect(copy).toHaveTextContent("Try again (does not change the schedule)");
    const mark = copy.querySelector("[data-practice-mark]")!;
    expect(mark.className).toMatch(/bg-transparent/);
    expect(mark.className).toMatch(/\bborder\b/);
    expect(within(copy).getByText("What does CNOT do?")).toBeInTheDocument();
    expect(practice("c-2")).toBeNull(); // the card that passed gets no copy
  });
});

describe("the practice copy cannot change the schedule", () => {
  it.each([true, false])("answering a recall copy leaves the card as the lapse left it (right: %p)", async (right) => {
    seedDueCard("c-1", recall);
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    answer(firstItem(), false);

    const today = epochDay(Date.now());
    expect(getCardState("c-1")).toMatchObject({ reps: 0, lapses: 1, stability: 1, dueEpochDay: today + 1 });
    const afterLapse = raw("c-1");

    const copy = practice("c-1")!;
    // The options are in another order than the attempt that missed.
    answer(copy, right);
    expect(copy.querySelector("[data-verdict]")).toHaveAttribute("data-verdict", right ? "right" : "wrong");
    expect(raw("c-1")).toBe(afterLapse);
    expect(within(copy).queryByText(/next review|comes back/i)).toBeNull();
    // The count and the banner stand: practice is not a second review.
    expect(document.querySelector('[data-session="revisit"]')).toHaveTextContent("1 to revisit");
  });

  it("solving a live copy leaves the card as the lapse left it", async () => {
    seedDueCard("challenge:lapse-live", challenge);
    render(<ReviewDashboard />);
    // Lapse it the way a learner does: look at the answer, then solve.
    const summary = await screen.findByText(/stuck\? show a correct answer/i);
    fireEvent.click(summary);
    await waitFor(() => expect(summary.closest("details")).toHaveAttribute("open"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));

    const today = epochDay(Date.now());
    expect(getCardState("challenge:lapse-live")).toMatchObject({ lapses: 1, dueEpochDay: today + 1 });
    const afterLapse = raw("challenge:lapse-live");
    expect(screen.getByRole("link", { name: "Re-read: Superposition" })).toBeInTheDocument();

    const copy = await waitFor(() => {
      const el = practice("challenge:lapse-live");
      expect(el && within(el).queryByRole("textbox")).toBeTruthy();
      return el!;
    });
    // A fresh attempt: the editor is empty again, with no answer on offer.
    expect(within(copy).getByRole("textbox")).toHaveValue("");
    expect(within(copy).queryByText(/stuck\?/i)).not.toBeInTheDocument();

    // A miss, then a solve, in the copy.
    fireEvent.change(within(copy).getByRole("textbox"), { target: { value: "X 0" } });
    fireEvent.click(within(copy).getByRole("button", { name: /^check$/i }));
    expect(raw("challenge:lapse-live")).toBe(afterLapse);
    fireEvent.change(within(copy).getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(within(copy).getByRole("button", { name: /^check$/i }));
    expect(within(copy).getByText(/correct/i)).toBeInTheDocument();
    expect(raw("challenge:lapse-live")).toBe(afterLapse);
    // No schedule line: nothing was scheduled.
    expect(within(copy).queryByText(/next review|comes back/i)).not.toBeInTheDocument();
  });

  it("mounting the copy does not erase the card's chapter", async () => {
    seedDueCard("c-1", located);
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    answer(firstItem(), false);
    expect(practice("c-1")).not.toBeNull();
    const stored = JSON.parse(localStorage.getItem("qc:card-content:c-1")!);
    expect(stored.href).toBe("/learn/01-foundations#entanglement");
    expect(stored.chapter).toBe("Entanglement");
  });
});

describe("the answered original folds away when the practice copies mount", () => {
  const body = (li: HTMLElement) => li.querySelector<HTMLElement>("[data-answered-body]")!;
  const toggle = (li: HTMLElement) => li.querySelector<HTMLElement>("[data-answered-toggle]");

  it("hides a lapsed card's answer, keeps its chip and link, and leaves a passed card open", async () => {
    seedDueCard("c-1", located);
    seedDueCard("c-2", qubit);
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    const [first, second] = screen.getAllByRole("listitem");
    answer(first, false);
    // Mid-session the card stays readable: nothing folds until the copies are there.
    expect(body(first)).not.toHaveAttribute("hidden");
    expect(toggle(first)).toBeNull();
    answer(second, true);

    expect(body(first)).toHaveAttribute("hidden");
    expect(within(body(first)).getByText("What does CNOT do?")).not.toBeVisible();
    expect(first).toHaveTextContent("To revisit");
    expect(within(first).getByRole("link", { name: "Re-read: Entanglement" })).toBeInTheDocument();
    expect(body(second)).not.toHaveAttribute("hidden");
    expect(toggle(second)).toBeNull();
    // The copy below starts unanswered.
    expect(within(practice("c-1")!).getByRole("button", { name: "Check answer" })).toBeInTheDocument();
  });

  it("opens again on request, as it was left, and closes again", async () => {
    seedDueCard("c-1", recall);
    render(<ReviewDashboard />);
    await screen.findByText("What does CNOT do?");
    const first = firstItem();
    answer(first, false);
    const button = toggle(first)!;
    expect(button).toHaveTextContent("Show the card as you left it");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveAttribute("aria-controls", body(first).id);

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveTextContent("Hide the card as you left it");
    expect(body(first)).not.toHaveAttribute("hidden");
    // The same mount: it still says what the answer did.
    expect(within(body(first)).getByText(/next review tomorrow/i)).toBeVisible();

    fireEvent.click(button);
    expect(body(first)).toHaveAttribute("hidden");
  });

  it("moves focus from the button that ended the session to the control that reopens the card", async () => {
    seedDueCard("challenge:lapse-live", challenge);
    render(<ReviewDashboard />);
    const summary = await screen.findByText(/stuck\? show a correct answer/i);
    fireEvent.click(summary);
    await waitFor(() => expect(summary.closest("details")).toHaveAttribute("open"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    const checkButton = screen.getByRole("button", { name: /^check$/i });
    checkButton.focus();
    fireEvent.click(checkButton);
    const first = firstItem();
    expect(body(first)).toHaveAttribute("hidden");
    // Check is inside the folded card now. Focus is on the control beside it.
    expect(document.activeElement).toBe(toggle(first));
  });

  it("a live card's solved editor is folded away too, above an empty copy", async () => {
    seedDueCard("challenge:lapse-live", challenge);
    render(<ReviewDashboard />);
    const summary = await screen.findByText(/stuck\? show a correct answer/i);
    fireEvent.click(summary);
    await waitFor(() => expect(summary.closest("details")).toHaveAttribute("open"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));

    const first = firstItem();
    expect(body(first)).toHaveAttribute("hidden");
    expect(body(first).querySelector("textarea")).toHaveValue("H 0"); // kept, not shown
    await waitFor(() => expect(screen.getAllByRole("textbox")).toHaveLength(1));
    expect(screen.getByRole("textbox")).toHaveValue("");
  });
});

