/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ModuleFeedback } from "@/components/module-feedback";
import { LocaleProvider } from "@/i18n";
import { feedbackFor } from "@/lib/feedback/questions";
import { getSections } from "@/lib/sections";

const URL_KEY = "NEXT_PUBLIC_FEEDBACK_URL";
const fetchMock = jest.fn();

function show(slug = "02-hardware", locale: "en" | "es" = "en") {
  localStorage.setItem("qc:locale", locale);
  return render(
    <LocaleProvider>
      <ModuleFeedback slug={slug} questions={feedbackFor(slug)} />
    </LocaleProvider>,
  );
}

const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body as string);

beforeEach(() => {
  process.env[URL_KEY] = "https://feedback.example/";
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 202 });
  global.fetch = fetchMock as unknown as typeof fetch;
  // jsdom has no AbortSignal.timeout.
  AbortSignal.timeout ??= () => new AbortController().signal;
});

afterEach(() => {
  delete process.env[URL_KEY];
  localStorage.clear();
});

describe("ModuleFeedback", () => {
  it("shows nothing until there is somewhere to send answers", () => {
    delete process.env[URL_KEY];
    const { container } = show();
    expect(container).toBeEmptyDOMElement();
  });

  it.each(getSections().map((s) => s.slug))("%s: names every question and option, and an open box", (slug) => {
    show(slug);
    for (const q of feedbackFor(slug)!.en) {
      const group = screen.getByRole("group", { name: q.text });
      for (const o of q.options) expect(within(group).getByRole("radio", { name: o.text })).not.toBeChecked();
    }
    expect(screen.getByRole("textbox", { name: "Anything else we should change?" })).toBeInTheDocument();
  });

  it("asks in Spanish on a Spanish page", () => {
    show("01-foundations", "es");
    expect(screen.getByRole("group", { name: feedbackFor("01-foundations")!.es[0].text })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar comentarios" })).toBeInTheDocument();
  });

  it("sends only the picks and the comment, with nothing that says who sent them", async () => {
    show();
    await userEvent.click(screen.getByRole("radio", { name: "Counting the extra SWAP gates" }));
    await userEvent.click(screen.getByRole("radio", { name: "Estimating the bill" }));
    await userEvent.type(screen.getByRole("textbox"), "  Show an IQM invoice.  ");
    await userEvent.click(screen.getByRole("button", { name: "Send feedback" }));

    expect(await screen.findByText(/we received your feedback/i)).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://feedback.example/feedback");
    expect(init).toMatchObject({ method: "POST", credentials: "omit", referrerPolicy: "no-referrer" });
    expect(init.headers).toEqual({ "content-type": "application/json" });
    expect(sentBody()).toEqual({
      section: "02-hardware",
      locale: "en",
      answers: { "hardware-choosing": "cost" },
      comment: "Show an IQM invoice.",
    });
  });

  it("takes a comment alone, and sends nothing when the form is empty", async () => {
    show();
    const send = screen.getByRole("button", { name: "Send feedback" });
    await userEvent.type(screen.getByRole("textbox"), "   ");
    await userEvent.click(send);
    expect(screen.getByRole("status")).toHaveTextContent("Pick an answer or write a comment first.");
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.type(screen.getByRole("textbox"), "Good pace");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await userEvent.click(send);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentBody()).toMatchObject({ answers: {}, comment: "Good pace" });
  });

  it("keeps the answers when sending fails, and can try again", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500 });
    show();
    const pick = screen.getByRole("radio", { name: "Estimating the bill" });
    await userEvent.click(pick);
    await userEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(await screen.findByText(/was not sent/i)).toBeInTheDocument();
    expect(pick).toBeChecked();

    await userEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(await screen.findByText(/we received your feedback/i)).toBeInTheDocument();
  });

  it("sends once when pressed twice", async () => {
    let finish: (value: unknown) => void = () => {};
    fetchMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    show();
    await userEvent.click(screen.getByRole("radio", { name: "Estimating the bill" }));
    await userEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    await userEvent.click(screen.getByRole("button", { name: "Sending…" }));
    finish({ ok: true, status: 202 });
    await screen.findByText(/we received your feedback/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("clears picks on request and stores nothing in the browser", async () => {
    show();
    const before = localStorage.length;
    const pick = screen.getByRole("radio", { name: "Estimating the bill" });
    await userEvent.click(pick);
    await userEvent.click(screen.getByRole("button", { name: "Clear answers" }));
    expect(pick).not.toBeChecked();
    expect(screen.queryByRole("button", { name: "Clear answers" })).not.toBeInTheDocument();
    expect(localStorage.length).toBe(before);
  });
});
