/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChaptersProvider, LessonChapter, LessonResume } from "@/components/lesson-chapters";
import { LocaleProvider } from "@/i18n";
import { resetArrivalForTests } from "@/lib/lesson-position";

const TITLES = ["The qubit", "Measurement", "Gates"];

function Lesson() {
  return (
    <LocaleProvider>
      <ChaptersProvider lesson="test-lesson">
        <h1>The lesson</h1>
        <LessonResume />
        <p>What this lesson is about.</p>
        {TITLES.map((title, index) => (
          <LessonChapter key={title} index={index} total={TITLES.length} minutes={4} widgets={index} slug={`c${index}`} title={title}>
            <p>Body of {title}</p>
            <h3 id={`inside-${index}`}>Inside {title}</h3>
          </LessonChapter>
        ))}
      </ChaptersProvider>
    </LocaleProvider>
  );
}

const chapter = (index: number) => document.querySelector(`[data-chapter-index="${index}"]`)!;
const isOpen = (index: number) => chapter(index).getAttribute("data-open") === "true";
const openOnes = () => TITLES.map((_, i) => i).filter(isOpen);

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = "";
  Element.prototype.scrollIntoView = jest.fn();
  window.scrollTo = jest.fn();
  resetArrivalForTests();
});

/** Lay a chapter out as if the reader were deep inside it: its body has scrolled up behind its heading. */
function pin(index: number, bodyTop: number) {
  const at = (top: number, height: number) => ({ top, bottom: top + height, height }) as DOMRect;
  chapter(index).querySelector<HTMLElement>("[data-chapter-heading]")!.getBoundingClientRect = () => at(57, 60);
  chapter(index).querySelector<HTMLElement>("[data-chapter-body]")!.getBoundingClientRect = () => at(bodyTop, 9000);
}

describe("LessonChapter", () => {
  it("opens the first chapter and keeps the rest closed but in the document", () => {
    render(<Lesson />);
    expect(openOnes()).toEqual([0]);
    // A closed body stays searchable by the browser's find-in-page.
    expect(chapter(1).querySelector("[data-chapter-body]")).toHaveAttribute("hidden", "until-found");
    expect(screen.getByText("Body of Measurement")).toBeInTheDocument();
  });

  it("draws each heading as the control for its own body", () => {
    render(<Lesson />);
    const button = screen.getByRole("button", { name: /Measurement/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button.closest("h2")).toHaveAttribute("id", "c1");
    expect(document.getElementById(button.getAttribute("aria-controls")!)).toBe(
      chapter(1).querySelector("[data-chapter-body]"),
    );
  });

  it("lets a reader open several chapters and close them again", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    await user.click(screen.getByRole("button", { name: /Gates/ }));
    expect(openOnes()).toEqual([0, 2]);
    await user.click(screen.getByRole("button", { name: /The qubit/ }));
    expect(openOnes()).toEqual([2]);
  });

  it("marks a chapter read, closes it and opens the next on continue", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    await user.click(chapter(0).querySelector<HTMLElement>("[data-chapter-continue]")!);
    expect(openOnes()).toEqual([1]);
    expect(chapter(0).querySelector("[data-read]")).toHaveAttribute("data-read", "true");
    expect(document.querySelector("[data-chapters-read]")).toHaveTextContent("1 of 3");
    expect(window.localStorage.getItem("ql-read:test-lesson")).toBe("0");
  });

  it("marks the section complete when its last unread chapter is read", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("ql-read:test-lesson", "0,1");
    render(<Lesson />);
    expect(window.localStorage.getItem("qc:section:test-lesson")).toBeNull();
    await user.click(chapter(2).querySelector<HTMLElement>("[data-chapter-continue]")!);
    expect(window.localStorage.getItem("qc:section:test-lesson")).toBe("1");
  });

  it("records how many chapters the lesson has, for the sidebar and the home page", () => {
    render(<Lesson />);
    expect(window.localStorage.getItem("ql-total:test-lesson")).toBe("3");
  });

  it("opens a returning reader at the first chapter they have not read", () => {
    window.localStorage.setItem("ql-read:test-lesson", "0,1");
    render(<Lesson />);
    expect(openOnes()).toEqual([2]);
  });

  it("opens all and closes all", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    await user.click(screen.getByRole("button", { name: "Open all" }));
    expect(openOnes()).toEqual([0, 1, 2]);
    await user.click(screen.getByRole("button", { name: "Close all" }));
    expect(openOnes()).toEqual([]);
  });

  it("opens the chapter a link points into, alone, when the reader arrives by it", () => {
    window.location.hash = "#inside-2";
    render(<Lesson />);
    expect(openOnes()).toEqual([2]);
  });

  it("opens the chapter around a heading when the address changes", () => {
    render(<Lesson />);
    act(() => {
      window.location.hash = "#inside-1";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(openOnes()).toEqual([0, 1]);
  });

  it("opens a closed chapter when find-in-page lands inside it", () => {
    render(<Lesson />);
    act(() => {
      chapter(2).querySelector("[data-chapter-body]")!.dispatchEvent(new Event("beforematch"));
    });
    expect(openOnes()).toEqual([0, 2]);
  });

  it("keeps the reader at a chapter's row when they close it from its pinned heading", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    // 1,600px into the chapter: the heading is pinned at 57..117 over its body.
    pin(0, -1600);
    await user.click(screen.getByRole("button", { name: /The qubit/ }));
    expect(openOnes()).toEqual([]);
    const scrolled = (Element.prototype.scrollIntoView as jest.Mock).mock.contexts;
    expect(scrolled).toEqual([chapter(0)]);
  });

  it("does not move the page when a chapter is closed from a heading in its own place", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    // The body starts where the heading ends: nothing is pinned.
    pin(0, 117);
    await user.click(screen.getByRole("button", { name: /The qubit/ }));
    expect(openOnes()).toEqual([]);
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  it("records the reader's place under ql-pos, outside qc:*, once they scroll", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    expect(window.localStorage.getItem("ql-pos:test-lesson")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Gates/ }));
    act(() => void window.dispatchEvent(new Event("scroll")));
    await act(() => new Promise((resolve) => setTimeout(resolve, 260)));
    const stored = JSON.parse(window.localStorage.getItem("ql-pos:test-lesson")!);
    expect(stored.open).toEqual([0, 2]);
    expect(stored).toEqual(expect.objectContaining({ chapter: expect.any(Number), block: -1 }));
    expect(Object.keys(window.localStorage).filter((k) => k.startsWith("qc:"))).toEqual([]);
  });

  it("does not record a place for a reader who has not moved", async () => {
    render(<Lesson />);
    await act(() => new Promise((resolve) => setTimeout(resolve, 260)));
    expect(window.localStorage.getItem("ql-pos:test-lesson")).toBeNull();
  });

  const SEEDED = JSON.stringify({ open: [0, 2], chapter: 2, block: -1, offset: 12 });
  const place = () => window.localStorage.getItem("ql-pos:test-lesson");
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 260)));
  const fire = (type: string) => act(() => void window.dispatchEvent(new Event(type)));

  it("records a place once the reader's own input has moved the page", async () => {
    render(<Lesson />);
    fire("wheel");
    fire("scroll");
    await settle();
    expect(JSON.parse(place()!).open).toEqual([0]);
  });

  it.each(["pagehide", "scroll"])("writes nothing on %s when the reader has done nothing", async (type) => {
    // The router scrolls a new page to its top, and a tab can close untouched:
    // neither is the reader moving.
    render(<Lesson />);
    fire(type);
    await settle();
    expect(place()).toBeNull();
  });

  it.each(["pagehide", "scroll"])("keeps the stored place on %s while the Resume link is on offer", async (type) => {
    window.localStorage.setItem("ql-pos:test-lesson", SEEDED);
    render(<Lesson />);
    expect(document.querySelector("[data-chapter-resume]")).not.toBeNull();
    fire(type);
    await settle();
    expect(place()).toBe(SEEDED);
  });

  it("keeps the stored place while the reader looks around with the link still on offer", async () => {
    window.localStorage.setItem("ql-pos:test-lesson", SEEDED);
    render(<Lesson />);
    fire("wheel");
    fire("touchmove");
    fire("scroll");
    await settle();
    fire("pagehide");
    expect(place()).toBe(SEEDED);
    expect(document.querySelector("[data-chapter-resume]")).not.toBeNull();
  });

  it("starts recording again once the reader opens a chapter themselves", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("ql-pos:test-lesson", SEEDED);
    render(<Lesson />);
    await user.click(screen.getByRole("button", { name: /Measurement/ }));
    await settle();
    expect(JSON.parse(place()!).open).toEqual([0, 1]);
  });

  it("does not rewrite the place of a reader who reloads and leaves without moving", async () => {
    window.localStorage.setItem("ql-pos:test-lesson", SEEDED);
    resetArrivalForTests(true);
    render(<Lesson />);
    // Past the hold, so only the reader's own stillness keeps the record.
    await act(() => new Promise((resolve) => setTimeout(resolve, 2600)));
    fire("scroll");
    await settle();
    fire("pagehide");
    expect(place()).toBe(SEEDED);
  });

  it("leaves scroll restoring to the browser on the pages that follow, even after a reload", () => {
    // After a reload the lesson's own "manual" is what the page finds on arrival.
    window.history.scrollRestoration = "manual";
    const { unmount } = render(<Lesson />);
    expect(window.history.scrollRestoration).toBe("manual");
    unmount();
    expect(window.history.scrollRestoration).toBe("auto");
  });

  it("puts the Resume link under the title, before the intro and the chapter controls", () => {
    window.localStorage.setItem("ql-pos:test-lesson", SEEDED);
    render(<Lesson />);
    const link = document.querySelector("[data-chapter-resume]")!;
    const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(screen.getByRole("heading", { level: 1 }), link)).toBe(true);
    expect(before(link, screen.getByText("What this lesson is about."))).toBe(true);
    expect(before(link, screen.getByRole("button", { name: "Open all" }))).toBe(true);
    // Drawn where it is in the document: nothing reorders it.
    expect(link.parentElement!.className).not.toMatch(/order-/);
  });

  it("moves focus to the chapter it resumes, so the next Tab starts there", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("ql-pos:test-lesson", SEEDED);
    render(<Lesson />);
    const focus = jest.spyOn(HTMLElement.prototype, "focus");
    screen.getByRole("button", { name: "Resume: 03 Gates" }).focus();
    focus.mockClear();
    await user.keyboard("{Enter}");
    const heading = screen.getByRole("button", { name: /^03\s*Gates|Gates/ });
    expect(heading).toHaveFocus();
    expect(heading).toHaveAttribute("aria-expanded", "true");
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).not.toBe(document.body);
    focus.mockRestore();
  });

  it("returns a reader who reloads or comes back to the chapters and place they left", () => {
    window.localStorage.setItem(
      "ql-pos:test-lesson",
      JSON.stringify({ open: [1, 2], chapter: 2, block: -1, offset: 40 }),
    );
    resetArrivalForTests(true);
    render(<Lesson />);
    expect(openOnes()).toEqual([1, 2]);
    // The page places the reader itself, in one step.
    expect(window.history.scrollRestoration).toBe("manual");
    expect(window.scrollTo).toHaveBeenCalledWith(0, 40);
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(document.querySelector("[data-chapter-resume]")).toBeNull();
  });

  it("offers a fresh visit its place as a link, and goes there when asked", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      "ql-pos:test-lesson",
      JSON.stringify({ open: [2], chapter: 2, block: -1, offset: 12 }),
    );
    render(<Lesson />);
    // A fresh visit opens as it always has, and nothing scrolls on its own.
    expect(openOnes()).toEqual([0]);
    expect(window.scrollTo).not.toHaveBeenCalled();
    const link = screen.getByRole("button", { name: "Resume: 03 Gates" });
    await user.click(link);
    expect(openOnes()).toEqual([2]);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 12);
    expect(document.querySelector("[data-chapter-resume]")).toBeNull();
  });

  it("offers no link when the stored place is the start of the lesson", () => {
    window.localStorage.setItem(
      "ql-pos:test-lesson",
      JSON.stringify({ open: [0], chapter: 0, block: 0, offset: 80 }),
    );
    render(<Lesson />);
    expect(document.querySelector("[data-chapter-resume]")).toBeNull();
  });

  it("drops the link once the reader chooses their own chapter", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      "ql-pos:test-lesson",
      JSON.stringify({ open: [2], chapter: 2, block: -1, offset: 0 }),
    );
    render(<Lesson />);
    expect(document.querySelector("[data-chapter-resume]")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: /Measurement/ }));
    expect(document.querySelector("[data-chapter-resume]")).toBeNull();
  });

  it("ignores a stored place that is not a place", () => {
    window.localStorage.setItem("ql-pos:test-lesson", '{"open":"<img src=x onerror=alert(1)>","chapter":2}');
    resetArrivalForTests(true);
    render(<Lesson />);
    expect(openOnes()).toEqual([0]);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("renders open, with no controls, outside a lesson", () => {
    render(
      <LocaleProvider>
        <LessonChapter index={0} total={1} minutes={1} widgets={0} slug="solo" title="Solo">
          <p>Body</p>
        </LessonChapter>
      </LocaleProvider>,
    );
    expect(isOpen(0)).toBe(true);
    expect(document.querySelector("[data-chapter-continue]")).toBeNull();
  });
});

describe("closed chapters in the static page", () => {
  it("marks a closed body data-closed, with no hidden attribute, in server output", async () => {
    const { renderToString } = await import("react-dom/server");
    const html = renderToString(<Lesson />);
    const bodies = html.match(/<div[^>]*data-chapter-body[^>]*>/g)!;
    expect(bodies).toHaveLength(TITLES.length);
    for (const tag of bodies) {
      expect(tag).not.toMatch(/\shidden(=|\s|>)/);
    }
    // The server opens the first chapter; the others are closed, and marked.
    expect(bodies.map((tag) => tag.includes('data-closed=""'))).toEqual([false, true, true]);
    expect(html).toContain("Body of <!-- -->Gates");
  });

  it("swaps the mark for hidden=until-found once hydrated", () => {
    render(<Lesson />);
    const closed = chapter(1).querySelector("[data-chapter-body]")!;
    expect(closed).toHaveAttribute("hidden", "until-found");
    expect(closed).not.toHaveAttribute("data-closed");
    const open = chapter(0).querySelector("[data-chapter-body]")!;
    expect(open).not.toHaveAttribute("hidden");
    expect(open).not.toHaveAttribute("data-closed");
  });

  it("opens the chapter that holds a #check- target on arrival", () => {
    function WithCheck() {
      return (
        <LocaleProvider>
          <ChaptersProvider lesson="test-lesson">
            {TITLES.map((title, index) => (
              <LessonChapter key={title} index={index} total={TITLES.length} minutes={4} widgets={1} slug={`c${index}`} title={title}>
                {index === 2 && <div id="check-quiz-x" data-check-anchor>check</div>}
              </LessonChapter>
            ))}
          </ChaptersProvider>
        </LocaleProvider>
      );
    }
    window.location.hash = "#check-quiz-x";
    render(<WithCheck />);
    expect(openOnes()).toEqual([2]);
  });
});
