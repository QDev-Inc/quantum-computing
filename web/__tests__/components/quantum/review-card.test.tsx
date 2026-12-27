/**
 * @jest-environment jsdom
 *
 * The marked question, through the recall card: the three forms of answer,
 * "I don't know", an unreadable number, the grade each gives, and the answer
 * kept for a later visit.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { LessonChapter } from "@/components/lesson-chapters";
import { ReviewCard } from "@/components/quantum/review-card";
import { optionOrder } from "@/lib/answer-check";
import { epochDay } from "@/lib/review-schedule";
import { getCardContent, getCardState } from "@/lib/review-store";
import { storedQuestion } from "@/lib/marked-question";
import { LocaleProvider, LOCALE_STORAGE_KEY } from "@/i18n";
import { cardSource, choice, dontKnow, multi, number, pick } from "../../_support/marked";

const today = () => epochDay(Date.now());
const group = () => screen.getByRole("group", { name: /^(Recall|Recordar) / });
const verdict = () => document.querySelector("[data-verdict]")?.getAttribute("data-verdict");
const boxes = () => screen.getAllByRole("textbox");
const seedState = (id: string, over: object = {}) =>
  localStorage.setItem(
    `qc:card:${id}`,
    JSON.stringify({ reps: 3, lapses: 0, stability: 6, difficulty: 5, dueEpochDay: today() - 1, lastEpochDay: today() - 7, ...over }),
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/learn/01-foundations");
});

describe("a choice", () => {
  it("asks before it tells: the question and options, and nothing of the answer", () => {
    render(<ReviewCard source={cardSource("c", { hint: "Think." })} />);
    expect(screen.getByRole("group", { name: "Recall Prompt c?" })).toBeInTheDocument();
    expect(screen.getByText("Choose one")).toBeInTheDocument();
    const options = within(screen.getByRole("group", { name: "Choose one" })).getAllByRole("button");
    expect(options.map((o) => o.textContent)).toEqual(
      optionOrder("c", 3).map((i) => choice.options[i].text),
    );
    for (const o of options) {
      expect(o).toHaveAttribute("aria-pressed", "false");
      expect(o).not.toHaveAttribute("data-mark");
    }
    expect(document.body).not.toHaveTextContent(/Why c\.|Because it is/);
    // No control rates the learner's own answer, before or after.
    dontKnow(group());
    expect(screen.queryByRole("button", { name: /^(Again|Hard|Good|Easy|Show answer)$/ })).toBeNull();
  });

  it("marks the right pick, explains it and schedules it as good", () => {
    render(<ReviewCard source={cardSource("c")} />);
    pick(group(), "Right one");
    expect(verdict()).toBe("right");
    expect(screen.getByText("Why c.")).toBeInTheDocument();
    expect(getCardState("c")).toMatchObject({ reps: 1, lapses: 0 });
    expect(screen.getByRole("button", { name: "Right one (your pick, right)" })).toHaveAttribute("data-mark", "right");
    expect(screen.queryByRole("button", { name: "Check answer" })).toBeNull();
    expect(document.activeElement).toHaveAttribute("role", "status");
  });

  it("marks a wrong pick by form and words, says why it is wrong, and shows the right one", () => {
    seedState("c");
    render(<ReviewCard source={cardSource("c")} />);
    pick(group(), "Wrong one");
    expect(verdict()).toBe("wrong");
    expect(screen.getByText("Because it is the wrong one.")).toBeInTheDocument();
    expect(screen.queryByText("Because it is the other one.")).toBeNull();
    const wrong = screen.getByRole("button", { name: "Wrong one (your pick, wrong)" });
    const right = screen.getByRole("button", { name: "Right one (right answer)" });
    expect(wrong.className).toMatch(/border-dashed/);
    expect(right.className).not.toMatch(/border-dashed/);
    expect(getCardState("c")).toMatchObject({ reps: 0, lapses: 1, dueEpochDay: today() + 1 });
  });

  it("asks for an answer first, and marks nothing", () => {
    render(<ReviewCard source={cardSource("c")} />);
    fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
    expect(screen.getByRole("status")).toHaveTextContent("Pick an answer first");
    expect(verdict()).toBeUndefined();
    expect(getCardState("c")).toBeNull();
  });

  it("asks sure or guessing, and brings a right guess back sooner than a sure one", () => {
    seedState("sure");
    seedState("guess");
    render(<><ReviewCard source={cardSource("sure")} /><ReviewCard source={cardSource("guess")} /></>);
    pick(screen.getByRole("group", { name: "Recall Prompt sure?" }), "Right one");
    const guess = screen.getByRole("group", { name: "Recall Prompt guess?" });
    fireEvent.click(within(guess).getByRole("button", { name: "Guessing" }));
    pick(guess, "Right one");
    expect(getCardState("guess")!.dueEpochDay).toBeLessThan(getCardState("sure")!.dueEpochDay);
  });
});

describe("select every one that is true", () => {
  it("is checkboxes, right only when all and no others are picked", () => {
    render(<ReviewCard source={cardSource("m", { check: multi })} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Guessing" })).toBeNull();
    pick(group(), "True A", "True B");
    expect(verdict()).toBe("right");
  });

  it("says how many true ones were left out", () => {
    render(<ReviewCard source={cardSource("m", { check: multi })} />);
    pick(group(), "True A");
    expect(verdict()).toBe("wrong");
    expect(document.querySelector("[data-missed]")).toHaveTextContent("You left out 1 right answer.");
    expect(screen.getByRole("checkbox", { name: "True B (right answer)" })).not.toBeChecked();
  });
});

describe("numbers", () => {
  const type = (...values: string[]) => values.forEach((value, i) => fireEvent.change(boxes()[i], { target: { value } }));

  it("names each box by its label and the question", () => {
    render(<ReviewCard source={cardSource("n", { check: number })} />);
    // The full keyboard: the iPhone number pad has no minus sign and no slash.
    for (const box of boxes()) expect(box).not.toHaveAttribute("inputmode");
    expect(boxes()[0]).toHaveAccessibleName("P(0) Prompt n?");
    expect(boxes()[0]).toHaveAttribute("autocomplete", "off");
  });

  it("reads a fraction, on Enter", () => {
    render(<ReviewCard source={cardSource("n", { check: number })} />);
    type("1/2", "100");
    fireEvent.submit(boxes()[1].closest("form")!);
    expect(verdict()).toBe("right");
    expect(getCardState("n")!.reps).toBe(1);
  });

  it("marks each box and gives the numbers, and knows a common miss", () => {
    render(<ReviewCard source={cardSource("n", { check: number })} />);
    type("0.25", "100");
    fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
    expect(verdict()).toBe("wrong");
    expect([...document.querySelectorAll("[data-field]")].map((f) => f.getAttribute("data-field"))).toEqual(["wrong", "right"]);
    expect(boxes()[0]).toHaveAccessibleDescription(/Not quite\. The number is 0\.5\. Anything within 0\.005 of it is right\./);
    expect(boxes()[1]).toHaveAccessibleDescription(/Right/);
    expect(screen.getByText("That is the amplitude squared twice.")).toBeInTheDocument();
  });

  it("does not mark text it cannot read: it says which box, and focuses it", () => {
    render(<ReviewCard source={cardSource("n", { check: number })} />);
    type("0.5", "a lot");
    fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
    expect(screen.getByRole("status")).toHaveTextContent("“a lot” does not read as a number, so nothing was marked.");
    expect(verdict()).toBeUndefined();
    expect(getCardState("n")).toBeNull();
    expect(boxes()[0]).not.toHaveAttribute("aria-invalid");
    expect(boxes()[1]).toHaveAttribute("aria-invalid", "true");
    expect(boxes()[1]).toHaveFocus();
    type("0.5", "100");
    expect(boxes()[1]).not.toHaveAttribute("aria-invalid");
    fireEvent.click(screen.getByRole("button", { name: "Check answer" }));
    expect(verdict()).toBe("right");
  });
});

describe("I don't know", () => {
  it("shows the answer without a verdict on the learner, and counts as a miss", () => {
    seedState("c");
    render(<ReviewCard source={cardSource("c")} />);
    dontKnow(group());
    expect(verdict()).toBe("dont-know");
    expect(screen.getByRole("status")).toHaveTextContent(/^Here is the answer\..*Why c\./);
    expect(screen.queryByText("Not quite")).toBeNull();
    expect(screen.getByRole("button", { name: "Right one (right answer)" })).toBeDisabled();
    expect(getCardState("c")).toMatchObject({ reps: 0, lapses: 1 });
  });
});

describe("the schedule", () => {
  it("is not moved by an answer before the card is due", () => {
    seedState("c", { dueEpochDay: today() + 5, lastEpochDay: today() - 1 });
    const before = localStorage.getItem("qc:card:c");
    render(<ReviewCard source={cardSource("c")} />);
    pick(group(), "Wrong one");
    expect(verdict()).toBe("wrong");
    expect(localStorage.getItem("qc:card:c")).toBe(before);
    expect(screen.queryByText(/next review|comes back/i)).toBeNull();
  });

  it("shows the streak until the card is answered, and none for a card never passed", () => {
    seedState("c");
    seedState("z", { reps: 0 });
    render(<><ReviewCard source={cardSource("c")} /><ReviewCard source={cardSource("z")} /></>);
    expect(screen.getAllByText(/in a row/)).toHaveLength(1);
    pick(screen.getByRole("group", { name: "Recall Prompt c?" }), "Right one");
    expect(screen.queryByText(/in a row/)).toBeNull();
  });

  it("discards a corrupt stored record instead of drawing it", () => {
    localStorage.setItem("qc:card:c", "{}");
    render(<ReviewCard source={cardSource("c")} />);
    expect(document.body).not.toHaveTextContent(/undefined|NaN/);
  });

  it("keeps with the card what /review needs to ask it again", () => {
    render(<ReviewCard source={cardSource("c", { hint: "Think." })} />);
    const stored = storedQuestion("c", getCardContent("c"));
    expect(stored).toMatchObject({ lang: "en", question: { cardId: "c", prompt: "Prompt c?", hint: "Think.", explanation: "Why c." } });
  });
});

describe("the kept answer", () => {
  const visit = (over: object = {}) => render(<ReviewCard source={cardSource("c", over)} />);

  it.each([
    ["a pick", () => pick(group(), "Wrong one"), "wrong"],
    ["I don't know", () => dontKnow(group()), "dont-know"],
  ])("shows %s on the next visit, marked, and grades nothing again", (_name, act, expected) => {
    const first = visit();
    act();
    const state = localStorage.getItem("qc:card:c");
    first.unmount();
    visit();
    expect(verdict()).toBe(expected);
    expect(screen.getByText("Your last answer, kept in this browser.")).toBeInTheDocument();
    expect(localStorage.getItem("qc:card:c")).toBe(state);
  });

  it("is withheld once the card is due, until it is asked for", () => {
    const first = visit();
    pick(group(), "Right one");
    first.unmount();
    seedState("c");
    visit();
    expect(verdict()).toBeUndefined();
    expect(screen.getByRole("button", { name: "Check answer" })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Why c.");
  });

  it.each([
    ["prompt", { prompt: "Another prompt?" }],
    ["check", { check: multi }],
  ])("is dropped when the question's %s changed", (_name, over) => {
    const first = visit();
    pick(group(), "Right one");
    first.unmount();
    visit(over);
    expect(verdict()).toBeUndefined();
  });

  it("clears with Try again, and an answer given after seeing the answer is assisted", () => {
    const first = visit();
    dontKnow(group());
    first.unmount();
    // The card is due again while its answer is on this screen.
    visit();
    seedState("c");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(verdict()).toBeUndefined();
    expect(within(screen.getByRole("group", { name: "Choose one" })).getAllByRole("button")[0]).toHaveFocus();
    pick(group(), "Right one");
    expect(verdict()).toBe("right");
    expect(getCardState("c")).toMatchObject({ reps: 0, lapses: 1, dueEpochDay: today() + 1 });
    expect(screen.getByRole("status")).toHaveTextContent(/looked at the answer first/i);
  });
});

describe("the way back to the chapter", () => {
  const inChapter = () =>
    render(
      <LessonChapter index={0} total={1} minutes={3} widgets={1} slug="the-qubit" title="The qubit">
        <ReviewCard source={cardSource("c")} />
      </LessonChapter>,
    );

  it("is offered after a miss, as a link within the page", () => {
    inChapter();
    pick(group(), "Wrong one");
    expect(screen.getByRole("link", { name: "Re-read: The qubit" })).toHaveAttribute("href", "#the-qubit");
  });

  it("is not offered after a right answer", () => {
    inChapter();
    pick(group(), "Right one");
    expect(document.querySelector("[data-reread]")).toBeNull();
  });
});

it("says what is wrong with a card it cannot read", () => {
  render(<ReviewCard source={JSON.stringify({ id: "x", prompt: "p", answer: "a" })} />);
  expect(screen.getByText(/every question is marked/)).toBeInTheDocument();
});

it("speaks Spanish", () => {
  localStorage.setItem(LOCALE_STORAGE_KEY, "es");
  render(
    <LocaleProvider>
      <ReviewCard source={cardSource("c", { check: number })} locale="es" />
    </LocaleProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Comprobar respuesta" }));
  expect(screen.getByRole("status")).toHaveTextContent("Escribe antes un número en cada casilla o pulsa No lo sé.");
  fireEvent.click(screen.getByRole("button", { name: "No lo sé" }));
  expect(screen.getByRole("status")).toHaveTextContent("Esta es la respuesta.");
  expect(storedQuestion("c", getCardContent("c"))!.lang).toBe("es");
});
