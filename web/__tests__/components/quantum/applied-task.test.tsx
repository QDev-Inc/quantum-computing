/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Quiz } from "@/components/quantum/quiz";
import { TASK_MIN_ANSWER } from "@/components/quantum/applied-task";
import { MAX_KEPT_CODE } from "@/lib/kept-work";
import { WIDGET_FENCES } from "../../_support/guides";
import { isAppliedTask, parseQuiz } from "@/lib/quiz-schema";

const task = {
  id: "t-task",
  q: "What would you run before you believed `it`?",
  hint: "Start from the counts.",
  a: "Run the second test.",
  rubric: ["Says whether the claim holds.", "Names the `line` at fault."],
  example: "### Diagnosis\nThe claim does not hold.\n\n| Circuit | Count |\n| --- | --- |\n| broken | 495 |\n\n```\nH 0\n\nCNOT 0 1\n```\n\n- first\n- second",
};
const source = JSON.stringify({ questions: [task] });
const OWN = "The counts alone do not show it, so I would measure in a second basis.";
const STUCK = "I ran both tests and stopped at the third gate.";

const box = () => screen.getByRole("textbox", { name: "Your answer" });
const show = () => screen.getByRole("button", { name: "Show the worked example" });
const write = (value: string) => fireEvent.change(box(), { target: { value } });

beforeEach(() => localStorage.clear());

describe("an applied task", () => {
  it("shows the question and what a good answer does from the start, and no answer", () => {
    render(<Quiz source={source} />);
    expect(screen.getByRole("group", { name: "Applied task" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "What a good answer does" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText("Run the second test.")).not.toBeInTheDocument();
    expect(screen.queryByText(/The claim does not hold/)).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show all answers/ })).not.toBeInTheDocument();
  });

  it("keeps the example closed until something is written, stays reachable, and says why", () => {
    render(<Quiz source={source} />);
    expect(show()).toHaveAttribute("aria-disabled", "true");
    expect(show()).toBeEnabled(); // in the tab order, unlike a disabled button
    expect(show()).toHaveAccessibleDescription(/once you have written an answer of your own.*Stuck\?/);
    show().focus();
    fireEvent.click(show());
    expect(box()).toHaveFocus();
    expect(screen.queryByText(/The claim does not hold/)).not.toBeInTheDocument();
    write("x".repeat(TASK_MIN_ANSWER - 1) + "   ");
    expect(show()).toHaveAttribute("aria-disabled", "true");
  });

  it("opens for a learner who is stuck and writes where they stopped", () => {
    render(<Quiz source={source} />);
    write(STUCK);
    expect(screen.getByText(/ready to open/)).toHaveAttribute("role", "status");
    expect(show()).not.toHaveAttribute("aria-disabled");
    fireEvent.click(show());
    expect(screen.getByRole("group", { name: "One worked example" })).toHaveTextContent("The claim does not hold.");
  });

  it("puts the learner's text and the example on screen together, with a tick for each line", () => {
    render(<Quiz source={source} />);
    write(OWN);
    fireEvent.click(show());
    expect(screen.getByText(OWN)).toBeInTheDocument();
    const example = screen.getByRole("group", { name: "One worked example" });
    expect(within(example).getByText("Run the second test.")).toBeInTheDocument();
    expect(within(example).getByRole("heading", { name: "Diagnosis" })).toBeInTheDocument();
    expect(within(example).getByRole("columnheader", { name: "Count" })).toBeInTheDocument();
    expect(within(example).getByRole("cell", { name: "495" })).toBeInTheDocument();
    expect(example.querySelector("pre")!.textContent).toBe("H 0\n\nCNOT 0 1");
    expect(within(example).getAllByRole("listitem")).toHaveLength(2);

    const before = JSON.stringify(Object.entries(localStorage));
    const line = screen.getByRole("checkbox", { name: "Names the line at fault." });
    fireEvent.click(line);
    expect(line).toBeChecked();
    // The ticks are the learner's own: nothing is written for them.
    expect(JSON.stringify(Object.entries(localStorage))).toBe(before);
  });

  it("hides again, with the text back in the box", () => {
    render(<Quiz source={source} />);
    write(OWN);
    fireEvent.click(show());
    const hide = screen.getByRole("button", { name: "Hide the worked example" });
    expect(hide).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(hide.getAttribute("aria-controls")!)).toBeInTheDocument();
    fireEvent.click(hide);
    expect(box()).toHaveValue(OWN);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("goes to the example when it opens, and back to the button when it closes", () => {
    const scrolled = jest.fn();
    Element.prototype.scrollIntoView = function (this: Element, how) {
      scrolled(this, how);
    };
    try {
      render(<Quiz source={source} />);
      write(OWN);
      expect(scrolled).not.toHaveBeenCalled();
      fireEvent.click(show());
      const example = screen.getByRole("group", { name: "One worked example" });
      expect(example).toHaveFocus();
      expect(scrolled.mock.calls).toEqual([[example, { block: "start" }]]);
      fireEvent.click(screen.getByRole("button", { name: "Hide the worked example" }));
      expect(show()).toHaveFocus();
      expect(scrolled).toHaveBeenLastCalledWith(show(), { block: "center" });
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("says so when the browser refuses to store the text, also after the card is mounted again", () => {
    const refuse = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      const first = render(<Quiz source={source} />);
      expect(screen.getByText(/a reload does not lose it/)).toBeInTheDocument();
      write(OWN);
      expect(screen.getByText(/This browser is not storing your text/)).toHaveAttribute("role", "status");
      expect(screen.queryByText(/a reload does not lose it/)).not.toBeInTheDocument();
      first.unmount();
      render(<Quiz source={source} />);
      expect(box()).toHaveValue(OWN);
      expect(screen.getByText(/This browser is not storing your text/)).toBeInTheDocument();
    } finally {
      refuse.mockRestore();
    }
    write(OWN + " More.");
    expect(screen.getByText(/a reload does not lose it/)).toBeInTheDocument();
  });

  it("says when the box is full", () => {
    render(<Quiz source={source} />);
    write("x".repeat(MAX_KEPT_CODE - 1));
    expect(screen.queryByText(/This box is full/)).not.toBeInTheDocument();
    write("x".repeat(MAX_KEPT_CODE));
    expect(screen.getByText(/This box is full\. It holds 12,000 characters/)).toHaveAttribute("role", "status");
  });

  it("keeps the text over a reload, and never the opened example", () => {
    const first = render(<Quiz source={source} />);
    write(OWN);
    fireEvent.click(show());
    first.unmount();
    render(<Quiz source={source} />);
    expect(box()).toHaveValue(OWN);
    expect(screen.queryByText(/The claim does not hold/)).not.toBeInTheDocument();
  });

  it("brings the text back in the other language and after the card falls due", () => {
    const first = render(<Quiz source={source} />);
    write(OWN);
    fireEvent.click(show());
    fireEvent.click(screen.getByRole("button", { name: "Good" }));
    first.unmount();
    jest.useFakeTimers().setSystemTime(Date.now() + 400 * 86_400_000);
    try {
      const translated = JSON.stringify({ questions: [{ ...task, q: "Otra pregunta", rubric: ["Una línea.", "Otra."] }] });
      render(<Quiz source={translated} />);
      expect(box()).toHaveValue(OWN);
    } finally {
      jest.useRealTimers();
    }
  });

  it("cannot be typed past what is kept", () => {
    render(<Quiz source={source} />);
    expect(box()).toHaveAttribute("maxlength", String(MAX_KEPT_CODE));
  });

  it("schedules its short question from the rating, and leaves the text and example out of review", () => {
    render(<Quiz source={source} />);
    write(OWN);
    fireEvent.click(show());
    const good = screen.getByRole("button", { name: "Good" });
    fireEvent.click(good);
    expect(good).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Next review/)).toHaveAttribute("role", "status");
    expect(localStorage.getItem("qc:card:quiz:t-task")).not.toBeNull();
    const content = localStorage.getItem("qc:card-content:quiz:t-task")!;
    expect(JSON.parse(content)).toMatchObject({ prompt: task.q, answer: task.a });
    expect(content).not.toContain("The claim does not hold");
    const synced = Object.entries(localStorage).filter(([k]) => k.startsWith("qc:"));
    expect(JSON.stringify(synced)).not.toContain(OWN);
  });

  it("shows the learner's text as text, never as markup", () => {
    render(<Quiz source={source} />);
    write('<img src=x onerror="alert(1)"> and `code` in it');
    fireEvent.click(show());
    const shown = document.querySelector("[data-attempt-shown]")!;
    expect(shown.querySelector("img, code")).toBeNull();
  });
});

describe("every task in the lessons", () => {
  const tasks = WIDGET_FENCES.filter((f) => f.lang === "quiz" && parseQuiz(f.body).questions.some(isAppliedTask));
  it.each(tasks.map((f) => [f.guide.file, f.body] as const))("%s can be worked by name alone", (_file, body) => {
    render(<Quiz source={body} />);
    fireEvent.click(show());
    write(STUCK);
    act(() => show().focus());
    fireEvent.click(show());
    const [item] = parseQuiz(body).questions.filter(isAppliedTask);
    const example = screen.getByRole("group", { name: "One worked example" });
    // Every table came out rectangular, and no block marker reached the page.
    for (const table of within(example).queryAllByRole("table")) {
      const widths = within(table).getAllByRole("row").map((r) => r.children.length);
      expect(new Set(widths).size).toBe(1);
    }
    const prose = [...example.querySelectorAll("p, li, td, th, h4")].map((n) => n.textContent ?? "");
    expect(prose.filter((s) => /^(#|- |\|)|\*\*|`/.test(s))).toEqual([]);
    expect(screen.getAllByRole("checkbox")).toHaveLength(item.rubric.length);
    fireEvent.click(screen.getByRole("button", { name: "Hard" }));
    expect(screen.getByText(/Next review/)).toBeInTheDocument();
  });
});
