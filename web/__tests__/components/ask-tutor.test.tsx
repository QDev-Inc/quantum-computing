/**
 * @jest-environment jsdom
 *
 * The lesson tutor's panel, rendered as the layout mounts it: no props. What the
 * member may ask, and what an answer cost, comes from a stubbed tutor.
 * ask-tutor-layout.test.tsx renders the real layout.
 */
import "@testing-library/jest-dom";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReadableStream } from "node:stream/web";
import { TextEncoder, TextDecoder } from "node:util";

// jsdom does not expose the streaming/encoding globals the tutor uses at runtime.
const g = globalThis as Record<string, unknown>;
g.ReadableStream ??= ReadableStream;
g.TextEncoder ??= TextEncoder;
g.TextDecoder ??= TextDecoder;

import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

import { AskTutor } from "@/components/ask-tutor";
import { LocaleProvider } from "@/i18n";
import { en } from "@/i18n/locales/en";
import { es } from "@/i18n/locales/es";
import { MAX_QUESTION_CHARS, TUTOR_CODES, TUTOR_ERROR_SENTINEL, TUTOR_META_SENTINEL } from "@/lib/tutor";
import { SITE_HEADER_ID, TUTOR_TRIGGER_ID } from "@/lib/layout-regions";

let mockPathname = "/learn/03-algorithms";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

let mockAuth = "authenticated";
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ status: mockAuth }) }));

let mockToken: string | undefined = "id-token-1";
jest.mock("aws-amplify/auth", () => ({
  fetchAuthSession: jest.fn(async () => ({ tokens: mockToken ? { idToken: { toString: () => mockToken } } : undefined })),
}));

const mockRefreshWallet = jest.fn(async () => {});
let mockWallet: unknown = null;
jest.mock("@/lib/wallet-store", () => ({
  refreshWallet: () => mockRefreshWallet(),
  walletSnapshot: () => ({ wallet: mockWallet }),
}));

const HAIKU = { id: "haiku-4-5", label: "Claude Haiku 4.5" };
const SONNET = { id: "sonnet-5", label: "Claude Sonnet 5" };
const OPUS = { id: "opus-5", label: "Claude Opus 5" };
const FABLE = { id: "fable-5", label: "Claude Fable 5" };

const PLUS = { access: "plan", tier: "plus", credits: 1234, creditsOwed: 0, models: [HAIKU, SONNET], defaultModel: HAIKU.id };
const TRIAL = { access: "trial", tier: "free", credits: 0, creditsOwed: 0, models: [HAIKU], defaultModel: HAIKU.id, trialLeft: 7 };

const receipt = (r: Record<string, unknown> = {}) =>
  `\n\n${TUTOR_META_SENTINEL}${JSON.stringify({ model: HAIKU.id, label: HAIKU.label, cutShort: false, credits: 1, balance: 1233, ...r })}`;
const refusal = (code: string, more: Record<string, unknown> = {}) =>
  `${TUTOR_ERROR_SENTINEL}${JSON.stringify({ code, message: "english text", ...more })}`;

function streamResponse(chunks: string[]) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
  return { ok: true, status: 200, body: stream } as unknown as Response;
}

function failedResponse(status: number, body = "") {
  return { ok: false, status, body: null, text: async () => body } as unknown as Response;
}
/** What the request limit in lambda/tutor/edge.yaml answers. */
const RATE_LIMITED = readFileSync(join(__dirname, "../../../lambda/tutor/edge.yaml"), "utf8").match(/Content: '(\{.*\})'/)![1];

/** An answer the test feeds by hand. */
function openStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
  const enc = new TextEncoder();
  return {
    response: { ok: true, status: 200, body } as unknown as Response,
    send: (text: string) => act(async () => controller.enqueue(enc.encode(text))),
    end: () => act(async () => controller.close()),
  };
}

interface Sent {
  body: Record<string, unknown>;
  init: RequestInit;
}
/** A tutor: `account` answers every status request, `answers` the questions in turn. */
function stubTutor(account: unknown, ...answers: (Response | Error | Promise<Response>)[]) {
  const status: Sent[] = [];
  const questions: Sent[] = [];
  const state = { account };
  global.fetch = jest.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    if (body.status) {
      status.push({ body, init });
      if ((state.account as Response).status) return state.account as Response;
      return streamResponse([JSON.stringify(state.account)]);
    }
    questions.push({ body, init });
    const next = answers.shift() ?? streamResponse(["ok", receipt()]);
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof fetch;
  return { status, questions, state };
}

/** Open the panel and wait for the form. */
async function openPanel() {
  fireEvent.click(screen.getByLabelText("Ask about this lesson"));
  return screen.findByLabelText("Your question");
}

/** Open the panel, type a question, and submit it with Enter. */
async function askQuestion(text = "why is it faster?") {
  const input = await openPanel();
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: "Enter" });
}

const ENV = {
  NEXT_PUBLIC_TUTOR_URL: "https://tutor.example/",
  NEXT_PUBLIC_TUTOR_METERED: "1",
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_TestPool",
  NEXT_PUBLIC_COGNITO_CLIENT_ID: "testclientid",
  NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
  NEXT_PUBLIC_AWS_REGION: "us-east-2",
};

describe("AskTutor", () => {
  beforeEach(() => {
    mockPathname = "/learn/03-algorithms";
    mockAuth = "authenticated";
    mockToken = "id-token-1";
    mockWallet = null;
    mockRefreshWallet.mockClear();
    Object.assign(process.env, ENV);
    stubTutor(PLUS);
  });
  afterEach(() => {
    for (const k of [...Object.keys(ENV), "NEXT_PUBLIC_BILLING_URL"]) delete process.env[k];
    localStorage.clear();
    // @ts-expect-error - jsdom has no fetch; remove the per-test mock
    delete global.fetch;
    jest.restoreAllMocks();
    document.body.style.overflow = "";
  });

  // A tutor address alone changes nothing: a panel that spends credits and pages
  // that say so come on together, or not at all (lib/live-features.ts).
  it.each(["NEXT_PUBLIC_TUTOR_URL", "NEXT_PUBLIC_TUTOR_METERED", "NEXT_PUBLIC_COGNITO_CLIENT_ID"])(
    "renders nothing, and takes no shortcut key, without %s",
    (missing) => {
      delete process.env[missing];
      render(<AskTutor />);
      expect(screen.queryByLabelText("Ask about this lesson")).toBeNull();
      const event = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, cancelable: true });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    },
  );

  it("renders nothing outside a lesson", () => {
    mockPathname = "/";
    render(<AskTutor />);
    expect(screen.queryByLabelText("Ask about this lesson")).toBeNull();
  });

  it("sits in the bottom-right corner at every width, which nothing else uses", () => {
    // The lesson menu's button used to own this corner below lg; it is docked
    // in the site header's bar now (nav.test.tsx).
    render(<AskTutor />);
    const trigger = screen.getByLabelText("Ask about this lesson");
    expect(trigger.className).toContain("bottom-4");
    expect(trigger.className).toContain("right-4");
    expect(trigger.className).toContain("lg:bottom-5");
    expect(trigger.className).toContain("lg:right-5");
  });

  it("hides the chord chip below lg, where no keyboard can press it", () => {
    render(<AskTutor />);
    const kbd = screen.getByLabelText("Ask about this lesson").querySelector("kbd");
    expect(kbd?.className).toContain("hidden");
    expect(kbd?.className).toContain("lg:inline-flex");
  });

  it("advertises the chord for THIS platform, not a hardcoded mac glyph", () => {
    // jsdom reports a non-mac platform, and the handler accepts ctrlKey too, so
    // the label must resolve rather than always claiming Command.
    render(<AskTutor />);
    const kbd = screen.getByLabelText("Ask about this lesson").querySelector("kbd");
    expect(kbd?.textContent).toBe("Ctrl K");
  });

  it("names the lesson with the canonical manifest title the Lambda is grounded in", () => {
    // The slug-derived label was a third derivation matching neither the system
    // prompt nor the page heading ("Quantum Ml", "Prereqs", "Algorithms").
    render(<AskTutor />);
    fireEvent.click(screen.getByLabelText("Ask about this lesson"));
    expect(screen.getByRole("dialog", { name: "Lesson tutor" })).toBeInTheDocument();
    expect(screen.getByText("Quantum Algorithms")).toBeInTheDocument();
  });

  it("opens with Cmd-K and closes with it through the same close path", () => {
    render(<AskTutor />);
    const trigger = screen.getByLabelText("Ask about this lesson");
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.getByRole("dialog", { name: "Lesson tutor" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus(); // close() ran, not a second inline copy of it
  });

  describe("the modal contract it claims with aria-modal", () => {
    it("locks body scroll and marks the background inert, restoring both on close", () => {
      // aria-modal HIDES the background from assistive tech; without inert and a
      // scroll lock the page it hides stays scrollable and pointer-reachable.
      const header = document.createElement("div");
      header.id = SITE_HEADER_ID;
      document.body.appendChild(header);

      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      expect(header).toHaveAttribute("inert");
      expect(document.body.style.overflow).toBe("hidden");

      fireEvent.click(screen.getByLabelText("Close tutor"));
      expect(header).not.toHaveAttribute("inert");
      expect(document.body.style.overflow).toBe("");
      header.remove();
    });

    it("leaves its OWN trigger reachable, since close() hands focus back to it", () => {
      render(<AskTutor />);
      const trigger = screen.getByLabelText("Ask about this lesson");
      expect(trigger.id).toBe(TUTOR_TRIGGER_ID); // in the shared inert list
      fireEvent.click(trigger);
      expect(trigger).not.toHaveAttribute("inert");
    });

    it("closes on Escape even after focus has left the dialog subtree", () => {
      // Clicking Ask used to evict focus to <body>, which is an ANCESTOR of the
      // dialog — a React onKeyDown prop never sees those keydowns, so Escape and
      // the focus trap died for the whole streaming window.
      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      (document.activeElement as HTMLElement | null)?.blur();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("dismisses on a scrim press, the only pointer exit on touch", () => {
      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      const scrim = document.querySelector(".animate-backdrop-fade");
      expect(scrim).toBeInTheDocument();
      fireEvent.mouseDown(scrim!);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("bounds the panel by the dynamic viewport so the composer clears iOS Safari's toolbar", () => {
      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      const dialog = screen.getByRole("dialog");
      expect(dialog.className).toContain("supports-[height:100dvh]:h-dvh");
      expect(dialog.className).not.toContain("inset-y-0");
      expect(dialog).toHaveAttribute("tabindex", "-1");
    });
  });

  it("sends the lesson, the question and a fresh token, and shows the answer and what it cost", async () => {
    const tutor = stubTutor(PLUS, streamResponse(["\n\nInter", "ference ", "cancels.", receipt({ credits: 2, balance: 1232 })]));
    render(<AskTutor />);
    const input = await openPanel();
    expect(document.getElementById("ask-tutor-balance")).toHaveTextContent("Balance: 1,234 credits");

    mockToken = "id-token-2"; // renewed since the panel opened
    fireEvent.change(input, { target: { value: "why is it faster?" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText("Interference cancels.")).toBeInTheDocument();
    await waitFor(() => expect(document.getElementById("ask-tutor-cost")).toHaveTextContent("Claude Haiku 4.5 · 2 credits"));

    expect(tutor.questions).toHaveLength(1);
    const { body, init } = tutor.questions[0];
    expect(body).toEqual({
      slug: "03-algorithms",
      question: "why is it faster?",
      model: "haiku-4-5",
      requestId: expect.stringMatching(/^[A-Za-z0-9-]{8,64}$/),
    });
    const headers = init.headers as Record<string, string>;
    // The token has its own header: CloudFront signs with Authorization.
    expect(headers["x-tutor-auth"]).toBe("id-token-2");
    expect(headers.Authorization).toBeUndefined();
    expect(headers["x-amz-content-sha256"]).toMatch(/^[0-9a-f]{64}$/);

    // The balance is the server's, the question is out of the box, and stays on show.
    expect(document.getElementById("ask-tutor-balance")).toHaveTextContent("Balance: 1,232 credits");
    expect(input).toHaveValue("");
    expect(screen.getByText("why is it faster?")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("TUTOR-META");
  });

  it("refreshes the site's own copy of the wallet after an answer, when there is one", async () => {
    process.env.NEXT_PUBLIC_BILLING_URL = "https://billing.example/";
    render(<AskTutor />);
    await askQuestion("first");
    await screen.findByText("ok");
    expect(mockRefreshWallet).not.toHaveBeenCalled();

    mockWallet = { credits: 1234 };
    const input = screen.getByLabelText("Your question");
    fireEvent.change(input, { target: { value: "second" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(mockRefreshWallet).toHaveBeenCalledTimes(1));
  });

  it("never shows part of a marker while the stream is running", async () => {
    const stream = openStream();
    stubTutor(PLUS, stream.response);
    render(<AskTutor />);
    await askQuestion();
    await stream.send("An answer.\n\n<<TUT");
    expect(await screen.findByText("An answer.")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("<<");
    await stream.send(receipt().trimStart().slice(5));
    await stream.end();
    await waitFor(() => expect(document.getElementById("ask-tutor-cost")).toHaveTextContent("1 credit"));
    expect(document.body.textContent).not.toContain("TUTOR");
  });

  it("announces the wait and the finished answer, not every piece of it", async () => {
    const stream = openStream();
    stubTutor(PLUS, stream.response);
    render(<AskTutor />);
    await askQuestion();
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector('[role="status"]')).toHaveTextContent("Thinking");
    await stream.send("Interference cancels.");
    expect(dialog.querySelector('[role="status"]')).toHaveTextContent("Thinking");
    await stream.send(receipt());
    await stream.end();
    await waitFor(() => expect(dialog.querySelector('[role="status"]')).toHaveTextContent("Answer ready. 1 credit"));
    expect(dialog.querySelectorAll("[aria-live], [aria-busy]")).toHaveLength(0);
  });

  it("says when an answer reached its length limit", async () => {
    stubTutor(PLUS, streamResponse(["Half of it", receipt({ cutShort: true, credits: 3 })]));
    render(<AskTutor />);
    await askQuestion();
    expect(await screen.findByText(/reached its length limit/i)).toBeInTheDocument();
    expect(screen.getByText("Half of it")).toBeInTheDocument();
    expect(document.getElementById("ask-tutor-cost")).toHaveTextContent("3 credits");
  });

  it("says a question that cost nothing cost nothing", async () => {
    stubTutor(PLUS, streamResponse(["ok", receipt({ credits: 0 })]));
    render(<AskTutor />);
    await askQuestion();
    await waitFor(() => expect(document.getElementById("ask-tutor-cost")).toHaveTextContent("no charge"));
  });

  it("counts free questions down, and closes the form after the last one", async () => {
    const tutor = stubTutor(
      { ...TRIAL, trialLeft: 1 },
      streamResponse(["The last one.", `${TUTOR_META_SENTINEL}${JSON.stringify({ ...HAIKU, model: HAIKU.id, cutShort: false, credits: 0, trialLeft: 0 })}`]),
    );
    render(<AskTutor />);
    await openPanel();
    expect(document.getElementById("ask-tutor-balance")).toHaveTextContent("1 free question left");
    expect(screen.queryByLabelText("Tutor model")).toBeNull();
    expect(screen.getByText("Claude Haiku 4.5")).toBeInTheDocument();

    const input = screen.getByLabelText("Your question");
    fireEvent.change(input, { target: { value: "q" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText("The last one.")).toBeInTheDocument();
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveAttribute("data-code", "trial_used");
    expect(notice).toHaveTextContent("You have used your 10 free questions.");
    expect(screen.getByRole("link", { name: "See plans and credits" })).toHaveAttribute("href", "/pricing");
    expect(screen.queryByLabelText("Your question")).toBeNull();
    // The answer and its cost stay, and focus stays in the dialog.
    expect(document.getElementById("ask-tutor-cost")).toHaveTextContent("free question");
    expect(screen.getByRole("dialog")).toHaveFocus();
    expect(tutor.questions).toHaveLength(1);
  });

  describe("who may ask", () => {
    it("signed out: says an account is needed, and signs in back to this lesson", async () => {
      mockAuth = "unauthenticated";
      const tutor = stubTutor(PLUS);
      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      const notice = screen.getByRole("alert");
      expect(notice).toHaveAttribute("data-code", "sign_in");
      expect(notice).toHaveTextContent(/needs a free QDEV account.*10 free questions/);
      expect(screen.getByRole("link", { name: "Sign in or create an account" })).toHaveAttribute(
        "href",
        "/login?next=%2Flearn%2F03-algorithms",
      );
      expect(screen.queryByLabelText("Your question")).toBeNull();
      expect(tutor.status).toHaveLength(0);
      expect(screen.getByRole("dialog")).toHaveFocus();
    });

    it("waits for the session before it says anything", () => {
      mockAuth = "configuring";
      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      expect(screen.getByText("Checking your account…")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it.each([
      ["no credits", { ...PLUS, credits: 0 }, "not_enough_credits", /do not cover this question/],
      ["a debt", { ...PLUS, access: "paused", creditsOwed: 300, models: [] }, "spending_paused", /300 credits owed/],
      ["no free questions left", { ...TRIAL, access: "none", trialLeft: 0, models: [] }, "trial_used", /used your 10 free questions/],
      ["free questions switched off", { ...TRIAL, access: "trial_off", trialLeft: 0, models: [] }, "trial_off", /^Free questions are not available right now/],
    ])("%s: says so, links to the plans, and offers no form", async (_name, account, code, copy) => {
      const tutor = stubTutor(account);
      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveAttribute("data-code", code);
      expect(notice).toHaveTextContent(copy);
      expect(screen.getByRole("link", { name: "See plans and credits" })).toHaveAttribute("href", "/pricing");
      expect(screen.queryByLabelText("Your question")).toBeNull();

      // Bought in another tab: checking again is enough.
      tutor.state.account = PLUS;
      fireEvent.click(screen.getByRole("button", { name: "Check again" }));
      expect(await screen.findByLabelText("Your question")).toHaveFocus();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("lets a former subscriber spend what is left", async () => {
      stubTutor({ ...PLUS, access: "credits", tier: "free", credits: 40 });
      render(<AskTutor />);
      await openPanel();
      expect(document.getElementById("ask-tutor-balance")).toHaveTextContent("Balance: 40 credits");
    });

    it("says the tutor is unavailable when it cannot read the account, and can try again", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => {});
      const tutor = stubTutor(failedResponse(503));
      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      expect(await screen.findByRole("alert")).toHaveAttribute("data-code", "unavailable");
      tutor.state.account = PLUS;
      fireEvent.click(screen.getByRole("button", { name: "Check again" }));
      expect(await screen.findByLabelText("Your question")).toBeInTheDocument();
    });

    it("asks to sign in when the session has ended", async () => {
      mockToken = undefined;
      render(<AskTutor />);
      fireEvent.click(screen.getByLabelText("Ask about this lesson"));
      expect(await screen.findByRole("alert")).toHaveAttribute("data-code", "sign_in");
      expect(screen.getByRole("link", { name: /sign in/i })).toBeInTheDocument();
    });

    it("asks the server again each time it opens", async () => {
      const tutor = stubTutor(PLUS);
      render(<AskTutor />);
      await openPanel();
      fireEvent.click(screen.getByLabelText("Close tutor"));
      tutor.state.account = { ...PLUS, credits: 9 };
      await openPanel();
      await waitFor(() => expect(document.getElementById("ask-tutor-balance")).toHaveTextContent("Balance: 9 credits"));
      expect(tutor.status).toHaveLength(2);
    });
  });

  describe("the model picker", () => {
    it("offers exactly the models the server names, each with its typical price", async () => {
      stubTutor({ ...PLUS, tier: "pro", models: [HAIKU, SONNET, OPUS, FABLE] });
      render(<AskTutor />);
      await openPanel();
      const options = Array.from(screen.getByLabelText("Tutor model").querySelectorAll("option"));
      expect(options.map((o) => o.value)).toEqual(["haiku-4-5", "sonnet-5", "opus-5", "fable-5"]);
      for (const o of options) expect(o.textContent).toMatch(/\(about \d+ credits?\)$/);
      expect(options[0]).toHaveTextContent("Claude Haiku 4.5 (about 1 credit)");
    });

    it("sends the chosen model", async () => {
      const tutor = stubTutor(PLUS);
      render(<AskTutor />);
      const input = await openPanel();
      fireEvent.change(screen.getByLabelText("Tutor model"), { target: { value: "sonnet-5" } });
      fireEvent.change(input, { target: { value: "q" } });
      fireEvent.keyDown(input, { key: "Enter" });
      await screen.findByText("ok");
      expect(tutor.questions[0].body.model).toBe("sonnet-5");
    });
  });

  describe("refusals and failures", () => {
    it.each(Object.keys(TUTOR_CODES))("%s: its own words, never the server's English or a code", async (code) => {
      stubTutor(PLUS, streamResponse([refusal(code)]));
      render(<AskTutor />);
      await askQuestion("q");
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveAttribute("data-code", code);
      expect(notice.textContent).not.toMatch(/english text|tutor\.refusal|\{\{|<</);
    });

    it("has words for every code in both languages, and no others", () => {
      const codes = [...Object.keys(TUTOR_CODES), "unreachable", "interrupted"].sort();
      for (const dict of [en, es]) expect(Object.keys(dict.tutor.refusal).sort()).toEqual(codes);
    });

    it.each(["en", "es"] as const)("says how many credits a question needs, and that only the real length is charged (%s)", async (locale) => {
      localStorage.setItem("qc:locale", locale);
      stubTutor(PLUS, streamResponse([refusal("not_enough_credits", { needed: 1500 })]));
      render(<LocaleProvider><AskTutor /></LocaleProvider>);
      fireEvent.click(await screen.findByLabelText(locale === "es" ? "Preguntar sobre esta lección" : "Ask about this lesson"));
      const input = await screen.findByLabelText(locale === "es" ? "Tu pregunta" : "Your question");
      fireEvent.change(input, { target: { value: "q" } });
      fireEvent.keyDown(input, { key: "Enter" });
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveAttribute("data-code", "not_enough_credits");
      expect(notice).toHaveTextContent(
        locale === "es" ? /1,500 créditos.*solo pagas la longitud real/i : /1,500 credits.*pay only for the real length/i,
      );
    });

    it("keeps the part of the answer that came before a failure", async () => {
      stubTutor(PLUS, streamResponse(["Partial answer. ", refusal("failed")]));
      render(<AskTutor />);
      await askQuestion("q");
      expect(await screen.findByRole("alert")).toHaveTextContent(/nothing was charged/i);
      expect(screen.getByText("Partial answer.")).toBeInTheDocument();
      // The question is still in the box, to send again.
      expect(screen.getByLabelText("Your question")).toHaveValue("q");
    });

    it("does not say nothing was charged when the stream just ends", async () => {
      stubTutor(PLUS, streamResponse(["Partial answer."]));
      render(<AskTutor />);
      await askQuestion("q");
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveAttribute("data-code", "interrupted");
      expect(notice).not.toHaveTextContent(/nothing was charged/i);
    });

    it.each([
      [429, "rate_limited", RATE_LIMITED],
      // Lambda's own 429: no free capacity, or the function was stopped by hand.
      // Waiting a minute, which is what rate_limited advises, does not help.
      [429, "unavailable", '{"Reason":"ReservedFunctionConcurrentInvocationLimitExceeded","message":"Rate Exceeded."}'],
      [429, "unavailable", ""],
      // A missing grant or a wrong body hash (lambda/tutor/README.md, step 6).
      [403, "unavailable", '{"Message":"Forbidden"}'],
      [503, "unavailable", ""],
      [413, "failed", ""],
    ])("HTTP %i reads as %s, never as a number (%s)", async (status, code, body) => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      stubTutor(PLUS, failedResponse(status, body));
      render(<AskTutor />);
      await askQuestion("q");
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveAttribute("data-code", code);
      expect(notice.textContent).not.toMatch(String(status));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(String(status)));
    });

    it("maps an unreachable endpoint to connection copy, not 'Failed to fetch'", async () => {
      stubTutor(PLUS, new TypeError("Failed to fetch"));
      render(<AskTutor />);
      await askQuestion("q");
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveTextContent(/check your connection/i);
      expect(notice.textContent).not.toMatch(/failed to fetch/i);
    });

    it("speaks Spanish, and links to the Spanish pricing page", async () => {
      localStorage.setItem("qc:locale", "es");
      stubTutor({ ...PLUS, credits: 0 });
      render(<LocaleProvider><AskTutor /></LocaleProvider>);
      fireEvent.click(await screen.findByLabelText("Preguntar sobre esta lección"));
      expect(await screen.findByRole("alert")).toHaveTextContent(/no cubren esta pregunta/i);
      expect(screen.getByRole("link", { name: "Ver planes y créditos" })).toHaveAttribute("href", "/es/pricing");
    });
  });

  describe("stopping", () => {
    it("freezes the answer, says it counts, and still reports the charge", async () => {
      const stream = openStream();
      const tutor = stubTutor(PLUS, stream.response);
      render(<AskTutor />);
      await askQuestion("q");
      await stream.send("The start");
      const stop = await screen.findByRole("button", { name: "Stop" });
      fireEvent.click(stop);
      expect(document.getElementById("ask-tutor-submit")).toBeInTheDocument();
      expect(screen.getByRole("dialog")).toHaveTextContent("this question still counts");
      expect(screen.getByLabelText("Your question")).toHaveFocus();
      expect(screen.getByLabelText("Your question")).toHaveValue("");

      await stream.send(" and the rest.");
      expect(screen.getByText("The start")).toBeInTheDocument();
      await stream.send(receipt({ credits: 2, balance: 1232 }));
      await stream.end();
      await waitFor(() => expect(document.getElementById("ask-tutor-cost")).toHaveTextContent("2 credits"));
      expect(document.getElementById("ask-tutor-balance")).toHaveTextContent("1,232");
      expect(tutor.questions).toHaveLength(1);
    });

    it("lets the next question replace a stopped one", async () => {
      const stream = openStream();
      stubTutor(PLUS, stream.response, streamResponse(["Second answer.", receipt()]));
      render(<AskTutor />);
      await askQuestion("first");
      await stream.send("First answer");
      fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
      const input = screen.getByLabelText("Your question");
      fireEvent.change(input, { target: { value: "second" } });
      fireEvent.keyDown(input, { key: "Enter" });
      expect(await screen.findByText("Second answer.")).toBeInTheDocument();
      expect(screen.queryByText(/still counts/)).toBeNull();
      expect(screen.queryByText("First answer")).toBeNull();
    });
  });

  it("sends one question however often Enter is pressed", async () => {
    const stream = openStream();
    const tutor = stubTutor(PLUS, stream.response);
    render(<AskTutor />);
    await askQuestion("q");
    const input = screen.getByLabelText("Your question");
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter" });
    await stream.send(receipt());
    await stream.end();
    await waitFor(() => expect(document.getElementById("ask-tutor-cost")).toBeInTheDocument());
    fireEvent.keyDown(input, { key: "Enter" }); // the box is empty now
    expect(tutor.questions).toHaveLength(1);
  });

  it("keeps an answer going while the panel is closed", async () => {
    const stream = openStream();
    const tutor = stubTutor(PLUS, stream.response);
    render(<AskTutor />);
    await askQuestion("q");
    await waitFor(() => expect(tutor.questions).toHaveLength(1));
    fireEvent.click(screen.getByLabelText("Close tutor"));
    expect(tutor.questions[0].init.signal?.aborted).toBe(false);
    await stream.send("Finished while closed.");
    await stream.send(receipt());
    await stream.end();
    await openPanel();
    expect(await screen.findByText("Finished while closed.")).toBeInTheDocument();
  });

  it("clears everything when the member signs out", async () => {
    stubTutor(PLUS, streamResponse(["Interference cancels.", receipt()]));
    const { rerender } = render(<AskTutor />);
    await askQuestion("a private question");
    await screen.findByText("Interference cancels.");
    mockAuth = "unauthenticated";
    rerender(<AskTutor />);
    expect(screen.queryByText("Interference cancels.")).toBeNull();
    expect(screen.queryByText("a private question")).toBeNull();
    expect(document.getElementById("ask-tutor-balance")).toBeNull();
    expect(screen.getByRole("alert")).toHaveAttribute("data-code", "sign_in");
  });

  it("clears the previous lesson's answer when the learner navigates to another lesson", async () => {
    // The panel lives in the ROOT layout, so route changes never unmount it: the
    // header re-labelled instantly while the old answer stayed on screen under it.
    stubTutor(PLUS, streamResponse(["Interference cancels.", receipt()]));

    const { rerender } = render(<AskTutor />);
    await askQuestion();
    expect(await screen.findByText("Interference cancels.")).toBeInTheDocument();

    mockPathname = "/learn/05-quantum-chemistry";
    rerender(<AskTutor />);

    expect(screen.queryByText("Interference cancels.")).toBeNull();
    expect(screen.getByText("Quantum Chemistry & Biochemistry")).toBeInTheDocument();
  });

  describe("the composer", () => {
    it("caps input at exactly the length the handler accepts", async () => {
      render(<AskTutor />);
      await openPanel();
      expect(screen.getByLabelText("Your question")).toHaveAttribute(
        "maxlength",
        String(MAX_QUESTION_CHARS)
      );
    });

    it("states the Enter / Shift+Enter contract a multi-line textarea otherwise hides", async () => {
      render(<AskTutor />);
      await openPanel();
      expect(screen.getByText(/shift\+enter for a new line/i)).toBeInTheDocument();
    });

    it("blocks submission with aria-disabled, so the button keeps focus and its trap slot", async () => {
      render(<AskTutor />);
      await openPanel();
      const submit = screen.getByRole("button", { name: "Ask" });
      expect(submit).toHaveAttribute("aria-disabled", "true");
      expect(submit).not.toBeDisabled(); // a hard `disabled` blurs to <body>
    });
  });

  it("restores focus to the trigger when the panel is closed", () => {
    render(<AskTutor />);
    const trigger = screen.getByLabelText("Ask about this lesson");
    fireEvent.click(trigger);
    fireEvent.click(screen.getByLabelText("Close tutor"));
    expect(trigger).toHaveFocus();
  });
});
