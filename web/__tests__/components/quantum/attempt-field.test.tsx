/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { Quiz } from "@/components/quantum/quiz";
import { ReviewCard } from "@/components/quantum/review-card";

const quiz = JSON.stringify({
  questions: [
    { id: "a-matmul", q: "What does `M @ v` do?", hint: "Think about shapes.", a: "Matrix multiplication." },
    { id: "a-conj", q: "Write the conjugate transpose of `M`.", a: "`M.conj().T`." },
  ],
});
const card = JSON.stringify({ id: "a-card", prompt: "What does H do to |0⟩?", answer: "It makes |+⟩." });

const SECRET = "my private attempt 7391";
const stored = () =>
  JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort()]);

describe("the Your answer field", () => {
  const fetchSpy = jest.fn();
  const beaconSpy = jest.fn();
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    fetchSpy.mockClear();
    beaconSpy.mockClear();
    (globalThis as { fetch?: unknown }).fetch = fetchSpy;
    (navigator as { sendBeacon?: unknown }).sendBeacon = beaconSpy;
  });

  describe("on a quiz", () => {
    it("sits above Show answer on every question, labelled with its question", () => {
      render(<Quiz source={quiz} />);
      const first = screen.getByLabelText("Your answer (optional), question 1");
      const second = screen.getByLabelText("Your answer (optional), question 2");
      expect(first.tagName).toBe("TEXTAREA");
      expect(second.tagName).toBe("TEXTAREA");
      const show = screen.getAllByRole("button", { name: "Show answer" })[0];
      expect(first.compareDocumentPosition(show) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Each described by its own question, then by the one note that says
      // where the text goes.
      const note = "What you write in Your answer stays on this page. It is not saved or sent.";
      expect(first).toHaveAccessibleDescription(new RegExp(`\\? ${note.replace(/\./g, "\\.")}$`));
      expect(second).toHaveAccessibleDescription(new RegExp(`${note.replace(/\./g, "\\.")}$`));
      expect(first.getAttribute("aria-describedby")).not.toBe(second.getAttribute("aria-describedby"));
      expect(screen.getAllByText(note)).toHaveLength(1);
    });

    it("is optional: the answer shows with nothing written, and alone", () => {
      render(<Quiz source={quiz} />);
      fireEvent.click(screen.getAllByRole("button", { name: "Show answer" })[0]);
      expect(screen.getByText("Matrix multiplication.")).toBeInTheDocument();
      expect(document.querySelector("[data-attempt-shown]")).toBeNull();
    });

    it("shows what was written beside the model answer after the reveal", () => {
      render(<Quiz source={quiz} />);
      fireEvent.change(screen.getByLabelText("Your answer (optional), question 1"), {
        target: { value: "It multiplies matrices" },
      });
      // The model answer is still hidden while the learner writes.
      expect(screen.queryByText("Matrix multiplication.")).not.toBeInTheDocument();
      fireEvent.click(screen.getAllByRole("button", { name: "Show answer" })[0]);

      const group = screen.getByRole("group", { name: "Answer to question 1" });
      expect(within(group).getByText("Your answer")).toBeInTheDocument();
      expect(within(group).getByText("It multiplies matrices")).toBeInTheDocument();
      expect(within(group).getByText("Matrix multiplication.")).toBeInTheDocument();
      // The field gives way to the comparison; the other question keeps its own.
      expect(screen.queryByLabelText("Your answer (optional), question 1")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Your answer (optional), question 2")).toBeInTheDocument();
    });

    it("comes back with its text when the answer is hidden again", () => {
      render(<Quiz source={quiz} />);
      fireEvent.change(screen.getByLabelText("Your answer (optional), question 1"), { target: { value: "draft" } });
      fireEvent.click(screen.getAllByRole("button", { name: "Show answer" })[0]);
      fireEvent.click(screen.getByRole("button", { name: "Hide answer" }));
      expect(screen.getByLabelText("Your answer (optional), question 1")).toHaveValue("draft");
    });

    it("keeps Show all answers, which puts each attempt beside its answer", () => {
      render(<Quiz source={quiz} />);
      fireEvent.change(screen.getByLabelText("Your answer (optional), question 2"), { target: { value: "M dagger" } });
      fireEvent.click(screen.getByRole("button", { name: "Show all answers" }));
      expect(screen.getByText("Matrix multiplication.")).toBeInTheDocument();
      const second = screen.getByRole("group", { name: "Answer to question 2" });
      expect(within(second).getByText("M dagger")).toBeInTheDocument();
      expect(document.querySelectorAll("[data-attempt-shown]")).toHaveLength(1);
    });

    it("says, at the rating row, to rate only what was tried first", () => {
      render(<Quiz source={quiz} />);
      expect(screen.queryByText("Rate only what you tried first.")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Show all answers" }));
      expect(screen.getAllByText("Rate only what you tried first.")).toHaveLength(2);
    });

    it("is never saved or sent: typing, revealing and rating leave no trace of the text", () => {
      render(<Quiz source={quiz} />);
      const before = stored();
      const field = screen.getByLabelText("Your answer (optional), question 1");
      fireEvent.change(field, { target: { value: SECRET } });
      expect(stored()).toBe(before);
      expect(field).not.toHaveAttribute("name");
      expect(field.closest("form")).toBeNull();
      expect(field).toHaveAttribute("autocomplete", "off");

      fireEvent.click(screen.getAllByRole("button", { name: "Show answer" })[0]);
      fireEvent.click(screen.getAllByRole("button", { name: "Good" })[0]);
      // The rating wrote the card; the attempt is in none of it.
      expect(stored()).not.toBe(before);
      expect(stored()).not.toContain(SECRET);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(beaconSpy).not.toHaveBeenCalled();
    });

    it("is gone after a reload", () => {
      const first = render(<Quiz source={quiz} />);
      fireEvent.change(screen.getByLabelText("Your answer (optional), question 1"), { target: { value: SECRET } });
      first.unmount();
      render(<Quiz source={quiz} />);
      expect(screen.getByLabelText("Your answer (optional), question 1")).toHaveValue("");
    });

    it("shows the learner's text as text, never as markup", () => {
      render(<Quiz source={quiz} />);
      fireEvent.change(screen.getByLabelText("Your answer (optional), question 1"), {
        target: { value: '<img src=x onerror="alert(1)"> `code`' },
      });
      fireEvent.click(screen.getAllByRole("button", { name: "Show answer" })[0]);
      const shown = document.querySelector("[data-attempt-shown]")!;
      expect(shown.querySelector("img")).toBeNull();
      expect(shown.querySelector("code")).toBeNull();
      expect(shown.textContent).toContain('<img src=x onerror="alert(1)"> `code`');
    });
  });

  describe("on a recall card", () => {
    it("sits above Show answer, with a label", () => {
      render(<ReviewCard source={card} />);
      const field = screen.getByLabelText("Your answer (optional)");
      expect(field.tagName).toBe("TEXTAREA");
      const show = screen.getByRole("button", { name: "Show answer" });
      expect(field.compareDocumentPosition(show) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.queryByText("It makes |+⟩.")).not.toBeInTheDocument();
      expect(field).toHaveAccessibleDescription(
        "What you write in Your answer stays on this page. It is not saved or sent.",
      );
    });

    it("several cards on a page are told apart by their prompts", () => {
      const other = JSON.stringify({ id: "a-card-2", prompt: "What does X do to |0⟩?", answer: "It makes |1⟩." });
      render(
        <>
          <ReviewCard source={card} />
          <ReviewCard source={other} />
        </>,
      );
      const fields = screen.getAllByLabelText(/Your answer \(optional\)/);
      expect(fields).toHaveLength(2);
      expect(fields[0]).toHaveAccessibleName("Your answer (optional) What does H do to |0⟩?");
      expect(fields[1]).toHaveAccessibleName("Your answer (optional) What does X do to |0⟩?");
    });

    it("keeps its note out of sight until the field is in use, and always as the description", () => {
      render(<ReviewCard source={card} />);
      const field = screen.getByLabelText(/Your answer \(optional\)/);
      const note = screen.getByText("What you write in Your answer stays on this page. It is not saved or sent.");
      expect(note).toHaveClass("sr-only");
      fireEvent.focus(field);
      expect(note).not.toHaveClass("sr-only");
      fireEvent.change(field, { target: { value: "plus" } });
      fireEvent.blur(field);
      expect(note).not.toHaveClass("sr-only"); // something is written
      fireEvent.change(field, { target: { value: "" } });
      expect(note).toHaveClass("sr-only");
      expect(field).toHaveAccessibleDescription(note.textContent!);
    });

    it("shows what was written beside the model answer, with the rating note", () => {
      render(<ReviewCard source={card} />);
      fireEvent.change(screen.getByLabelText("Your answer (optional)"), { target: { value: "plus state" } });
      fireEvent.click(screen.getByRole("button", { name: "Show answer" }));
      expect(screen.getByText("Your answer")).toBeInTheDocument();
      expect(screen.getByText("plus state")).toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Answer" })).toHaveTextContent("It makes |+⟩.");
      expect(screen.getByText("Rate only what you tried first.")).toBeInTheDocument();
    });

    it("the reveal works with nothing written", () => {
      render(<ReviewCard source={card} />);
      fireEvent.click(screen.getByRole("button", { name: "Show answer" }));
      expect(screen.getByRole("region", { name: "Answer" })).toBeInTheDocument();
      expect(document.querySelector("[data-attempt-shown]")).toBeNull();
    });

    it("is never saved or sent, and a rating clears it", () => {
      render(<ReviewCard source={card} />);
      const before = stored();
      fireEvent.change(screen.getByLabelText("Your answer (optional)"), { target: { value: SECRET } });
      expect(stored()).toBe(before);
      fireEvent.click(screen.getByRole("button", { name: "Show answer" }));
      fireEvent.click(screen.getByRole("button", { name: "Good" }));
      expect(stored()).not.toContain(SECRET);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(beaconSpy).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Your answer (optional)")).toHaveValue("");
    });
  });
});
