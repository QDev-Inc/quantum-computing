/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReviewDashboard } from "@/components/review-dashboard";
import { Challenge } from "@/components/quantum/challenge";
import { epochDay } from "@/lib/review-schedule";
import { getCardContent, getCardState } from "@/lib/review-store";
import { resetFetchedQuestions, storedQuestion } from "@/lib/marked-question";
import { choice, pick, recallContent } from "../_support/marked";
import { LocaleProvider, LOCALE_STORAGE_KEY } from "@/i18n";

// The bloch widget (and its display-caps hooks) probe matchMedia on mount.
function mockMatchMedia() {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }));
}

/** Seed a card that is due today (graded once, due day already passed). */
function seedDueCard(id: string, content: Record<string, unknown>) {
  const today = epochDay(Date.now());
  localStorage.setItem(
    `qc:card:${id}`,
    JSON.stringify({
      reps: 1,
      lapses: 0,
      stability: 1,
      difficulty: 5,
      dueEpochDay: today - 1,
      lastEpochDay: today - 2,
    })
  );
  localStorage.setItem(`qc:card-content:${id}`, JSON.stringify(content));
}

const challengeSource = JSON.stringify({
  id: "d1-live",
  prompt: "Prepare |+> on one qubit.",
  qubits: 1,
  target: { program: "H 0" },
  starter: "",
});

describe("ReviewDashboard live re-attempt dispatch", () => {
  beforeEach(() => {
    localStorage.clear();
    mockMatchMedia();
  });

  it.each(["basic-1", "quiz:basic-1"])("asks %s again as the marked question it was", async (id) => {
    seedDueCard(id, recallContent(id));
    render(<ReviewDashboard />);
    expect(await screen.findByText(`Prompt ${id}?`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check answer" })).toBeInTheDocument();
    pick(screen.getByRole("listitem"), "Right one");
    expect(getCardState(id)!.reps).toBe(2);
    expect(screen.getByText(/reviewed — next review/i)).toBeInTheDocument();
  });

  it("re-mounts a challenge card as the LIVE Challenge widget", async () => {
    seedDueCard("challenge:d1-live", {
      prompt: "Prepare |+> on one qubit.",
      answer: "One correct circuit: `H 0`",
      kind: "challenge",
      source: challengeSource,
    });
    render(<ReviewDashboard />);
    // The live widget has an editor + Check — a recall card has neither.
    expect(await screen.findByRole("textbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /check/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check answer" })).not.toBeInTheDocument();
  });

  it("solving the live widget advances the due card's schedule and keeps it mounted", async () => {
    seedDueCard("challenge:d1-live", {
      prompt: "Prepare |+> on one qubit.",
      answer: "One correct circuit: `H 0`",
      kind: "challenge",
      source: challengeSource,
    });
    render(<ReviewDashboard />);
    fireEvent.change(await screen.findByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /check/i }));

    // The card was due, so gradeCardIfDue advanced it (reps 1 -> 2)...
    const card = getCardState("challenge:d1-live")!;
    expect(card.reps).toBe(2);
    // ...and the session roster keeps the solved widget mounted so the learner
    // can read the verdict instead of it vanishing mid-read (review-voiced copy).
    expect(screen.getByText(/reviewed — next review/i)).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });

  it("re-mounts a debug card as the LIVE Fix-the-circuit widget and grades a fix", async () => {
    const debugSource = JSON.stringify({
      id: "d1-debug",
      prompt: "The Bell prep below never entangles the qubits. Fix it.",
      qubits: 2,
      broken: { program: "H 0\nCNOT 1 0" },
      target: { program: "H 0\nCNOT 0 1" },
    });
    localStorage.setItem("qc:debug:d1-debug", "1"); // fixed once, in the lesson
    seedDueCard("debug:d1-debug", {
      prompt: "The Bell prep below never entangles the qubits. Fix it.",
      answer: "One correct circuit: `H 0; CNOT 0 1`",
      kind: "debug",
      source: debugSource,
    });
    render(<ReviewDashboard />);
    // The DEBUG widget specifically: editor seeded with the BROKEN circuit.
    expect(await screen.findByRole("textbox")).toHaveValue("H 0\nCNOT 1 0");
    // surface="review" reached the widget: persistent Fixed badge suppressed.
    expect(screen.queryByText("Fixed")).not.toBeInTheDocument();
    // Solving grades the due card (reps 1 -> 2) with review-voiced copy.
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(getCardState("debug:d1-debug")!.reps).toBe(2);
    expect(screen.getByText(/reviewed — next review/i)).toBeInTheDocument();
  });

  it("re-mounts an expect card as the LIVE Expectation widget and grades a commit", async () => {
    const expectSource = JSON.stringify({
      id: "d1-expect",
      prompt: "What is the expectation of Z on |+>?",
      program: "H 0",
      observable: "Z 0",
    });
    seedDueCard("expect:d1-expect", {
      prompt: "What is the expectation of Z on |+>?",
      answer: "⟨Z₀⟩ = 0.00 for `H 0`",
      kind: "expect",
      source: expectSource,
    });
    render(<ReviewDashboard />);
    // The EXPECT widget specifically: value options + the lock button.
    expect(await screen.findByRole("button", { name: /lock in prediction/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "0.00" }));
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));
    expect(getCardState("expect:d1-expect")!.reps).toBe(2);
    expect(screen.getByText(/reviewed — next review/i)).toBeInTheDocument();
  });

  it("re-mounts a bloch card as the LIVE Bloch-target widget", async () => {
    seedDueCard("bloch:d1-bloch", {
      prompt: "Place |+>.",
      answer: "Target state: |+>",
      kind: "bloch",
      source: JSON.stringify({
        id: "d1-bloch",
        prompt: "Place |+>.",
        target: { program: "H 0" },
      }),
    });
    render(<ReviewDashboard />);
    expect(await screen.findByRole("button", { name: /check position/i })).toBeInTheDocument();
  });

  // Kept answers (kept-work) belong to the lesson. A challenge solved there
  // has its solving circuit stored in this browser; /review must mount the
  // same challenge with the starter, and must not touch the stored copy.
  it("a review card opens blank even when the lesson has the learner's answer kept", async () => {
    const lesson = render(<Challenge source={challengeSource} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    lesson.unmount();
    const keptKey = Object.keys(localStorage).find((k) => k.startsWith("ql-keep:"))!;
    const kept = localStorage.getItem(keptKey);
    expect(JSON.parse(kept!)).toMatchObject({ code: "H 0", solved: true });
    seedDueCard("challenge:d1-live", {
      prompt: "Prepare |+> on one qubit.",
      answer: "One correct circuit: `H 0`",
      kind: "challenge",
      source: challengeSource,
    });

    render(<ReviewDashboard />);
    const editor = await screen.findByRole("textbox", { name: "Your circuit" });
    expect(editor).toHaveValue("");
    expect(screen.queryByText(/kept in this browser|due for review/i)).not.toBeInTheDocument();
    fireEvent.change(editor, { target: { value: "X 0" } });
    expect(localStorage.getItem(keptKey)).toBe(kept);
  });

  it("shows the prompt and a link to the lesson, and no marking, for a Rep cached before kind/source existed", async () => {
    seedDueCard("challenge:old-style", {
      prompt: "Old challenge prompt.",
      answer: "One correct circuit: `H 0`",
    });
    render(<ReviewDashboard />);
    expect(await screen.findByText("Old challenge prompt.")).toBeInTheDocument();
    expect(document.querySelector("[data-unasked]")).not.toBeNull();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/one correct circuit/i)).not.toBeInTheDocument();
  });

  // "not-a-kind" is an own-property MISS, the one class of corrupt value that
  // can never reach Object.prototype — so it passed even while a raw index read
  // resolved "constructor" to Object, which React then invoked as a component
  // and threw "Objects are not valid as a React child", taking out the whole
  // route (src/app carries no error.tsx).
  it.each(["not-a-kind", "constructor", "__proto__", "toString"])(
    "shows the prompt alone for the corrupt stored kind %p",
    async (kind) => {
      seedDueCard("challenge:corrupt", {
        prompt: "Corrupt kind prompt.",
        answer: "A.",
        kind,
        source: challengeSource,
      });
      render(<ReviewDashboard />);
      expect(await screen.findByText("Corrupt kind prompt.")).toBeInTheDocument();
      expect(document.querySelector("[data-unasked]")).not.toBeNull();
      // The sr-only roster line must not leak engine text either.
      expect(screen.queryByText(/native code/i)).not.toBeInTheDocument();
    }
  );

  it("drops a due card whose content cache is missing instead of drawing a blank slot", async () => {
    // The schedule write and the content write are independent setItem calls,
    // so a failed/evicted content write mints a due card the roster cannot draw.
    const today = epochDay(Date.now());
    localStorage.setItem(
      "qc:card:orphan-1",
      JSON.stringify({
        reps: 1, lapses: 0, stability: 1, difficulty: 5,
        dueEpochDay: today - 1, lastEpochDay: today - 2,
      })
    );
    seedDueCard("basic-1", recallContent("basic-1"));
    render(<ReviewDashboard />);

    await screen.findByText("Prompt basic-1?");
    // One renderable item, and the counter says so — it used to read "1 / 2"
    // (or skip a number entirely) by counting the undrawable card.
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText(/1 \/ 1 · Recall/)).toBeInTheDocument();
  });

  it("shows the honest empty state when every due card is undrawable", async () => {
    const today = epochDay(Date.now());
    localStorage.setItem(
      "qc:card:orphan-1",
      JSON.stringify({
        reps: 1, lapses: 0, stability: 1, difficulty: 5,
        dueEpochDay: today - 1, lastEpochDay: today - 2,
      })
    );
    render(<ReviewDashboard />);
    // Previously: a "1 due now" header above completely empty space, because the
    // empty state gated on the unfiltered roster length.
    expect(await screen.findByText(/nothing due/i)).toBeInTheDocument();
  });

  it("renders the roster with list semantics and per-item status chips", async () => {
    seedDueCard("basic-1", recallContent("basic-1"));
    seedDueCard("challenge:d1-live", {
      prompt: "Prepare |+> on one qubit.",
      answer: "One correct circuit: `H 0`",
      kind: "challenge",
      source: challengeSource,
    });
    render(<ReviewDashboard />);
    await screen.findByRole("textbox", { name: "Your circuit" });
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getAllByText("Due")).toHaveLength(2);
    expect(screen.queryByText("Reviewed")).not.toBeInTheDocument();
  });

  it("marks a solved card Reviewed, keeps it dimmed-but-mounted, and completes the session", async () => {
    seedDueCard("challenge:d1-live", {
      prompt: "Prepare |+> on one qubit.",
      answer: "One correct circuit: `H 0`",
      kind: "challenge",
      source: challengeSource,
    });
    render(<ReviewDashboard />);
    fireEvent.change(await screen.findByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(screen.getByText("Reviewed")).toBeInTheDocument();
    expect(screen.queryByText("Due")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeInTheDocument(); // still mounted
    expect(screen.getByText(/session complete/i)).toBeInTheDocument();
    // Review-surface copy, not lesson copy.
    expect(screen.getByText(/reviewed — next review/i)).toBeInTheDocument();
    expect(screen.queryByText(/added to your review/i)).not.toBeInTheDocument();
  });

  it("does not show the challenge's persistent Solved badge before the re-attempt", async () => {
    localStorage.setItem("qc:challenge:d1-live", "1"); // solved once, in the lesson
    seedDueCard("challenge:d1-live", {
      prompt: "Prepare |+> on one qubit.",
      answer: "One correct circuit: `H 0`",
      kind: "challenge",
      source: challengeSource,
    });
    render(<ReviewDashboard />);
    await screen.findByRole("textbox");
    expect(screen.queryByText("Solved")).not.toBeInTheDocument();
  });

  it("offers a remediation answer for live re-attempts", async () => {
    seedDueCard("challenge:d1-live", {
      prompt: "Prepare |+> on one qubit.",
      answer: "One correct circuit: `H 0`",
      kind: "challenge",
      source: challengeSource,
    });
    render(<ReviewDashboard />);
    await screen.findByRole("textbox");
    const summary = screen.getByText(/stuck\? show a correct answer/i);
    // The answer is read when the panel opens (see StuckAnswer), so it is not
    // in the page before that. Updated with that change: this used to find
    // the text inside the closed panel.
    expect(screen.queryByText(/one correct circuit/i)).not.toBeInTheDocument();
    fireEvent.click(summary);
    expect(await screen.findByText(/one correct circuit/i)).toBeInTheDocument();
  });

  it("words the remediation answer in the reader's language on the first visit after a switch", async () => {
    // Graded in English on the lesson page, so the stored answer is English.
    seedDueCard("challenge:d1-live", {
      prompt: "Prepare |+> on one qubit.",
      answer: "One correct circuit: `H 0`",
      kind: "challenge",
      source: challengeSource,
    });
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    render(
      <LocaleProvider>
        <ReviewDashboard />
      </LocaleProvider>,
    );
    await screen.findByRole("textbox");
    // The live widget rewrote the stored answer in Spanish as it mounted,
    // after the dashboard had read the English one.
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem("qc:card-content:challenge:d1-live")!).answer).toBe(
        "Un circuito correcto: `H 0`",
      ),
    );
    fireEvent.click(screen.getByText("¿Atascado? Muestra una respuesta correcta"));
    // Backticks are inline code in the panel, as they are in a question.
    expect((await screen.findByText("Un circuito correcto:")).closest("p")).toHaveTextContent("Un circuito correcto: H 0");
    expect(screen.queryByText(/one correct circuit/i)).not.toBeInTheDocument();
  });

  it("an answered recall card stays on the page with nothing left to press", async () => {
    seedDueCard("basic-1", recallContent("basic-1"));
    render(<ReviewDashboard />);
    await screen.findByText("Prompt basic-1?");
    pick(screen.getByRole("listitem"), "Right one");
    expect(screen.getByText("Why basic-1.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /check answer|don't know|try again/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/stuck\?/i)).not.toBeInTheDocument();
    // Nothing is kept from /review for the lesson to show.
    expect(Object.keys(localStorage).filter((k) => k.startsWith("ql-keep:"))).toEqual([]);
  });

  it("remounts a rostered card fresh when it comes due again (tab open past midnight)", async () => {
    const t0 = 1_800_000_000_000; // fixed base time
    const nowSpy = jest.spyOn(Date, "now").mockReturnValue(t0);
    try {
      seedDueCard("challenge:d1-live", {
        prompt: "Prepare |+> on one qubit.",
        answer: "One correct circuit: `H 0`",
        kind: "challenge",
        source: challengeSource,
      });
      render(<ReviewDashboard />);
      fireEvent.change(await screen.findByRole("textbox"), { target: { value: "H 0" } });
      fireEvent.click(screen.getByRole("button", { name: "Check" }));
      expect(screen.getByText(/reviewed — next review/i)).toBeInTheDocument();

      // Days pass while the tab stays open; the card comes due again.
      nowSpy.mockReturnValue(t0 + 40 * 86_400_000);
      fireEvent(window, new Event("qc-progress"));

      // The generation bump remounted a FRESH widget: verdict gone, editor
      // reset to the starter, and the item is Due again.
      expect(await screen.findByText("Due")).toBeInTheDocument();
      expect(screen.queryByText(/reviewed — next review/i)).not.toBeInTheDocument();
      expect(screen.getByRole("textbox")).toHaveValue("");
    } finally {
      nowSpy.mockRestore();
    }
  });
});

/**
 * A quiz question or recall card cached before questions were marked holds a
 * prompt and an answer, and no check. Its question comes from the published
 * file, and where that fails the card is shown and not marked.
 */
describe("ReviewDashboard: a card that kept no question", () => {
  const old = { prompt: "Old prompt?", answer: "Old answer." };
  const published = {
    version: 1,
    questions: {
      "quiz:old": {
        prompt: "New prompt?",
        check: choice,
        explanation: "New answer.",
        href: "/learn/00-prereqs#the-born-rule",
        chapter: "The Born rule",
      },
    },
  };
  const respond = (body: unknown, ok = true) => {
    const fetchMock = jest.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }));
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  };
  const realFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetFetchedQuestions();
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  it("asks the published question, once fetched, and moves the schedule it already had", async () => {
    const fetchMock = respond(published);
    seedDueCard("quiz:old", old);
    const { container } = render(<ReviewDashboard />);
    // While it loads there is nothing to press and no answer on show.
    expect(container.querySelector("[aria-hidden]")).not.toBeNull();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(await screen.findByText("New prompt?")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/review-questions.json");
    pick(screen.getByRole("listitem"), "Wrong one");
    expect(getCardState("quiz:old")).toMatchObject({ reps: 0, lapses: 1 });
    expect(screen.getByRole("link", { name: "Re-read: The Born rule" })).toHaveAttribute(
      "href",
      "/learn/00-prereqs#the-born-rule",
    );
    // The card keeps the question now, so the next review needs no fetch.
    expect(storedQuestion("quiz:old", getCardContent("quiz:old"))!.question.prompt).toBe("New prompt?");
  });

  it("does not fetch for a card that has its question", async () => {
    const fetchMock = respond(published);
    seedDueCard("basic-1", recallContent("basic-1"));
    render(<ReviewDashboard />);
    await screen.findByText("Prompt basic-1?");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["the file cannot be read", () => respond({}, false)],
    ["the file is not what it should be", () => respond([])],
    ["the network fails", () => { global.fetch = jest.fn(async () => { throw new Error("offline"); }) as unknown as typeof fetch; }],
    ["the question is not in the file", () => respond({ questions: {} })],
    ["the question in the file cannot be marked", () => respond({ questions: { "quiz:old": { prompt: "x" } } })],
  ])("shows the prompt and the lesson, and no marking, when %s", async (_name, arrange) => {
    arrange();
    seedDueCard("quiz:old", { ...old, href: "/learn/01-foundations#the-qubit" });
    const before = localStorage.getItem("qc:card:quiz:old");
    render(<ReviewDashboard />);
    expect(await screen.findByText("Old prompt?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Answer it in the lesson" })).toHaveAttribute(
      "href",
      "/learn/01-foundations#the-qubit",
    );
    expect(screen.queryByText("Old answer.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(localStorage.getItem("qc:card:quiz:old")).toBe(before);
  });

  it("asks in the reader's language when the card was cached in the other one", async () => {
    const fetchMock = respond({ questions: { "basic-1": { ...published.questions["quiz:old"], prompt: "¿Nueva?" } } });
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    seedDueCard("basic-1", recallContent("basic-1"));
    render(<LocaleProvider><ReviewDashboard /></LocaleProvider>);
    expect(await screen.findByText("¿Nueva?")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/es/review-questions.json");
    expect(screen.getByText(/1 \/ 1 · Recordar/)).toBeInTheDocument();
  });

  it("falls back to the question it kept, in the other language, when the file cannot be read", async () => {
    respond({}, false);
    localStorage.setItem(LOCALE_STORAGE_KEY, "es");
    seedDueCard("basic-1", recallContent("basic-1"));
    render(<LocaleProvider><ReviewDashboard /></LocaleProvider>);
    expect(await screen.findByText("Prompt basic-1?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Comprobar respuesta" })).toBeInTheDocument();
  });
});

/**
 * Opening "Stuck? Show a correct answer" and then solving used to count as a
 * clean recall: ratingForSolve(0) is "good", so a card the learner could not
 * recall had its interval doubled. Opening the panel now stores a mark for the
 * card's due window (lib/review-peek), every live widget reads it when it
 * grades, and a correct attempt is graded the lapse it stands in for.
 */
describe("ReviewDashboard: a solve after peeking at the answer", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    mockMatchMedia();
  });

  /** Open the remediation panel the way a learner does: click its summary. */
  async function peek(index = 0) {
    const summary = (await screen.findAllByText(/stuck\? show a correct answer/i))[index];
    fireEvent.click(summary);
    await waitFor(() => expect(summary.closest("details")).toHaveAttribute("open"));
  }

  /** A mature card (seen four times, 12-day interval), due today. */
  function seedMatureDueCard(id: string, content: Record<string, unknown>) {
    const today = epochDay(Date.now());
    localStorage.setItem(
      `qc:card:${id}`,
      JSON.stringify({
        reps: 4,
        lapses: 0,
        stability: 12,
        difficulty: 5,
        dueEpochDay: today,
        lastEpochDay: today - 12,
      })
    );
    localStorage.setItem(`qc:card-content:${id}`, JSON.stringify(content));
  }

  const challengeContent = {
    prompt: "Prepare |+> on one qubit.",
    answer: "One correct circuit: `H 0`",
    kind: "challenge",
    source: challengeSource,
  };

  it("control: an unassisted solve of a mature card grows its interval", async () => {
    seedMatureDueCard("challenge:d1-live", challengeContent);
    render(<ReviewDashboard />);
    fireEvent.change(await screen.findByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    const card = getCardState("challenge:d1-live")!;
    expect(card.reps).toBe(5);
    expect(card.stability).toBeGreaterThan(12);
  });

  it("a challenge solved after peeking lapses: back tomorrow, with the reason shown", async () => {
    seedMatureDueCard("challenge:d1-live", challengeContent);
    render(<ReviewDashboard />);
    await peek();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));

    const today = epochDay(Date.now());
    const card = getCardState("challenge:d1-live")!;
    expect(card).toMatchObject({ reps: 0, lapses: 1, stability: 1, dueEpochDay: today + 1 });
    expect(
      screen.getByText("You looked at the answer first, so this card comes back tomorrow.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/reviewed — next review/i)).not.toBeInTheDocument();
  });

  it("a debug fix made after peeking lapses too", async () => {
    const debugSource = JSON.stringify({
      id: "d1-debug",
      prompt: "The Bell prep below never entangles the qubits. Fix it.",
      qubits: 2,
      broken: { program: "H 0\nCNOT 1 0" },
      target: { program: "H 0\nCNOT 0 1" },
    });
    seedMatureDueCard("debug:d1-debug", {
      prompt: "The Bell prep below never entangles the qubits. Fix it.",
      answer: "One correct circuit: `H 0; CNOT 0 1`",
      kind: "debug",
      source: debugSource,
    });
    render(<ReviewDashboard />);
    await peek();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0\nCNOT 0 1" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(getCardState("debug:d1-debug")).toMatchObject({ reps: 0, lapses: 1, stability: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("a correct prediction committed after peeking lapses (the one-shot widgets)", async () => {
    seedMatureDueCard("expect:d1-expect", {
      prompt: "What is the expectation of Z on |+>?",
      answer: "⟨Z₀⟩ = 0.00 for `H 0`",
      kind: "expect",
      source: JSON.stringify({
        id: "d1-expect",
        prompt: "What is the expectation of Z on |+>?",
        program: "H 0",
        observable: "Z 0",
      }),
    });
    render(<ReviewDashboard />);
    await peek();
    fireEvent.click(screen.getByRole("button", { name: "0.00" }));
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));
    expect(getCardState("expect:d1-expect")).toMatchObject({ reps: 0, lapses: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("a recall card answered right after peeking lapses, and the panel gives the right option and why", async () => {
    seedMatureDueCard("basic-1", recallContent("basic-1"));
    render(<ReviewDashboard />);
    await peek();
    const panel = screen.getByText(/stuck\?/i).closest("details")!;
    expect(panel).toHaveTextContent(/Right one.*Why basic-1\./);
    pick(document.querySelector<HTMLElement>("[data-question]")!, "Right one");
    expect(getCardState("basic-1")).toMatchObject({ reps: 0, lapses: 1, stability: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("a peek on one card does not mark another", async () => {
    seedMatureDueCard("challenge:d1-live", challengeContent);
    seedMatureDueCard("challenge:d2-live", {
      ...challengeContent,
      source: JSON.stringify({ ...JSON.parse(challengeSource), id: "d2-live" }),
    });
    render(<ReviewDashboard />);
    await peek(0);
    const boxes = screen.getAllByRole("textbox");
    const checks = screen.getAllByRole("button", { name: /^check$/i });
    fireEvent.change(boxes[1], { target: { value: "H 0" } });
    fireEvent.click(checks[1]);
    expect(getCardState("challenge:d2-live")!.reps).toBe(5);
  });

  it("a reload between the peek and the solve does not launder the peek", async () => {
    seedMatureDueCard("challenge:d1-live", challengeContent);
    const first = render(<ReviewDashboard />);
    await peek();
    first.unmount(); // "reload"
    render(<ReviewDashboard />);
    fireEvent.change(await screen.findByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(getCardState("challenge:d1-live")).toMatchObject({ reps: 0, lapses: 1, stability: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("a peek on /review follows the card to its lesson page", async () => {
    seedMatureDueCard("challenge:d1-live", challengeContent);
    const review = render(<ReviewDashboard />);
    await peek();
    review.unmount(); // the learner opens the lesson instead
    render(<Challenge source={challengeSource} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(getCardState("challenge:d1-live")).toMatchObject({ reps: 0, lapses: 1, stability: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("the next due window starts unmarked", async () => {
    seedMatureDueCard("challenge:d1-live", challengeContent);
    const first = render(<ReviewDashboard />);
    await peek();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "H 0" } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    first.unmount();
    // Tomorrow: the lapsed card is due again, and this time it is recalled.
    const tomorrow = Date.now() + 86_400_000;
    const nowSpy = jest.spyOn(Date, "now").mockReturnValue(tomorrow);
    try {
      render(<ReviewDashboard />);
      fireEvent.change(await screen.findByRole("textbox"), { target: { value: "H 0" } });
      fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
      expect(getCardState("challenge:d1-live")).toMatchObject({ reps: 1, lapses: 1 });
      expect(screen.queryByText(/you looked at the answer first/i)).not.toBeInTheDocument();
    } finally {
      nowSpy.mockRestore();
    }
  });

  // The other three live widgets on this path: each must read the mark and
  // grade a correct attempt "again".
  it.each([
    {
      kind: "bloch",
      id: "bloch:d1-bloch",
      source: { id: "d1-bloch", prompt: "Place |+>.", target: { program: "H 0" } },
      answer: "Target state: |+>",
      solve: () => {
        fireEvent.change(screen.getByLabelText(/polar angle theta in radians/i), {
          target: { value: String(Math.PI / 2) },
        });
        fireEvent.click(screen.getByRole("button", { name: /check position/i }));
      },
    },
    {
      kind: "predict",
      id: "predict:d1-predict",
      source: {
        id: "d1-predict",
        prompt: "Which basis states can this Bell circuit produce?",
        program: "H 0\nCNOT 0 1",
        mode: "nonzero-states",
      },
      answer: "|00⟩ and |11⟩",
      solve: () => {
        fireEvent.click(screen.getByRole("checkbox", { name: "|00⟩" }));
        fireEvent.click(screen.getByRole("checkbox", { name: "|11⟩" }));
        fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));
      },
    },
    {
      kind: "cost",
      id: "cost:d1-cost",
      source: { id: "d1-cost", prompt: "One task of 2,000 shots on IonQ?", provider: "IonQ", shots: 2000 },
      answer: "$160.30",
      solve: () => {
        fireEvent.click(screen.getByRole("button", { name: "$160.30" }));
        fireEvent.click(screen.getByRole("button", { name: /lock in estimate/i }));
      },
    },
  ])("a $kind card solved after peeking lapses", async ({ kind, id, source, answer, solve }) => {
    seedMatureDueCard(id, {
      prompt: source.prompt,
      answer,
      kind,
      source: JSON.stringify(source),
    });
    render(<ReviewDashboard />);
    await peek();
    solve();
    expect(getCardState(id)).toMatchObject({ reps: 0, lapses: 1, stability: 1 });
    expect(screen.getByText(/you looked at the answer first/i)).toBeInTheDocument();
  });

  it("a wrong commit after peeking gets the ordinary note: the miss, not the peek, is why", async () => {
    seedMatureDueCard("expect:d1-expect", {
      prompt: "What is the expectation of Z on |+>?",
      answer: "⟨Z₀⟩ = 0.00 for `H 0`",
      kind: "expect",
      source: JSON.stringify({
        id: "d1-expect",
        prompt: "What is the expectation of Z on |+>?",
        program: "H 0",
        observable: "Z 0",
      }),
    });
    render(<ReviewDashboard />);
    await peek();
    fireEvent.click(screen.getByRole("button", { name: "1.00" }));
    fireEvent.click(screen.getByRole("button", { name: /lock in prediction/i }));
    expect(getCardState("expect:d1-expect")).toMatchObject({ reps: 0, lapses: 1 });
    expect(screen.getByText(/reviewed — next review/i)).toBeInTheDocument();
    expect(screen.queryByText(/you looked at the answer first/i)).not.toBeInTheDocument();
  });
});
