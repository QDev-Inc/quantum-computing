/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChaptersProvider, LessonChapter, LessonLength, LessonResume } from "@/components/lesson-chapters";
import type { OutlineChapter, PracticeNotebook } from "@/lib/lesson-outline";
import type { ChapterCheck } from "@/lib/lesson-checks";
import { LocaleProvider } from "@/i18n";
import { resetArrivalForTests } from "@/lib/lesson-position";

const TITLES = ["The qubit", "Measurement", "Gates"];

function Lesson({ aliases }: { aliases?: Record<string, string> } = {}) {
  return (
    <LocaleProvider>
      <ChaptersProvider lesson="test-lesson" aliases={aliases}>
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

  it("follows a link copied in the lesson's other language", () => {
    window.location.hash = `#${encodeURIComponent("medición")}`;
    render(<Lesson aliases={{ "medición": "c1", c1: "medición" }} />);
    expect(openOnes()).toEqual([1]);
    expect((Element.prototype.scrollIntoView as jest.Mock).mock.contexts).toEqual([chapter(1)]);
  });

  it("ignores a link to a heading neither language has", () => {
    window.location.hash = "#constructor";
    render(<Lesson aliases={{ "medición": "c1" }} />);
    expect(openOnes()).toEqual([0]);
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

describe("how long, and what comes next", () => {
  const notebook = (over: Partial<PracticeNotebook> = {}): PracticeNotebook => ({
    filename: "04-stats.ipynb",
    title: "Measurement & Statistics",
    runnable: true,
    exercises: 2,
    minutes: 25,
    href: "/lab/lab/index.html?path=04-stats.ipynb",
    ...over,
  });
  const outline: OutlineChapter[] = [
    { anchor: "c0", title: "The qubit", minutes: 4, practice: [] },
    {
      anchor: "c1",
      title: "Measurement",
      minutes: 6,
      practice: [notebook(), notebook({ filename: "09-local.ipynb", title: "Local one", runnable: false, exercises: 1, minutes: 150 })],
    },
    { anchor: "c2", title: "Gates", minutes: 10, practice: [] },
  ];
  const untried: ChapterCheck[] = [{ id: "predict:p1", anchor: "predict:p1" }];
  function Sized({ notebooks = 0, checks = [] }: { notebooks?: number; checks?: ChapterCheck[] }) {
    return (
      <LocaleProvider>
        <ChaptersProvider lesson="test-lesson" outline={outline} notebooks={{ count: 5, minutes: 180 }}>
          <LessonLength />
          {outline.map((c, i) => (
            <LessonChapter key={c.anchor} index={i} total={3} minutes={c.minutes} widgets={0} notebooks={i === 2 ? notebooks : 0} checks={checks} slug={c.anchor} title={c.title}>
              <p>Body</p>
            </LessonChapter>
          ))}
        </ChaptersProvider>
      </LocaleProvider>
    );
  }
  const length = () => document.querySelector("[data-lesson-length]")!;
  const button = (i: number) => chapter(i).querySelector<HTMLElement>("[data-chapter-continue]")!;

  it("gives the lesson's length to a new reader, then what is left", async () => {
    const user = userEvent.setup();
    render(<Sized />);
    expect(length()).toHaveTextContent("About 20 min to work through · 5 notebooks to practice in");
    await user.click(button(0));
    expect(length()).toHaveTextContent("About 16 min left");
    await user.click(button(1));
    await user.click(button(2));
    expect(length()).toHaveTextContent("All 3 chapters read");
  });

  it("says it in Spanish", () => {
    window.localStorage.setItem("qc:locale", "es");
    render(<Sized />);
    expect(length()).toHaveTextContent("Cerca de 20 min para recorrerla · 5 cuadernos para practicar");
    expect(button(0)).toHaveTextContent("Marcar como leído y continuar: Measurement");
  });

  it("names the next chapter on the continue button, and the last chapter's only marks it read", () => {
    render(<Sized />);
    expect(button(0)).toHaveTextContent(/^Mark read and continue: Measurement$/);
    expect(button(1)).toHaveTextContent(/^Mark read and continue: Gates$/);
    expect(button(2)).toHaveTextContent(/^Mark read$/);
  });

  it.each([
    ["en", /^Mark read, next: Measurement$/, /^Mark read$/],
    ["es", /^Marcar como leído, siguiente: Measurement$/, /^Marcar como leído$/],
  ])("words the button as a mark, and still names the chapter, while a check is untried (%s)", (locale, first, last) => {
    window.localStorage.setItem("qc:locale", locale);
    render(<Sized checks={untried} />);
    expect(button(0)).toHaveTextContent(first);
    expect(button(2)).toHaveTextContent(last);
  });

  it("goes past a chapter already read to the next one that is not", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("ql-read:test-lesson", "1");
    render(<Sized />);
    expect(button(0)).toHaveTextContent(/^Mark read and continue: Gates$/);
    await user.click(button(0));
    expect(openOnes()).toEqual([2]);
  });

  it("opens no finished chapter when the one just read was the last left", async () => {
    // A learner who had read everything but a chapter in the middle.
    const user = userEvent.setup();
    window.localStorage.setItem("ql-read:test-lesson", "0,2");
    render(<Sized />);
    expect(openOnes()).toEqual([1]);
    expect(button(1)).toHaveTextContent(/^Mark read$/);
    await user.click(button(1));
    expect(window.localStorage.getItem("qc:section:test-lesson")).toBe("1");
    expect(openOnes()).toEqual([]);
    expect((Element.prototype.scrollIntoView as jest.Mock).mock.contexts).toEqual([chapter(1)]);
  });

  it.each([
    ["en", /^Continue: Measurement$/],
    ["es", /^Continuar: Measurement$/],
  ])("leads a reader going over a finished lesson from chapter to chapter (%s)", async (locale, label) => {
    const user = userEvent.setup();
    window.localStorage.setItem("qc:locale", locale);
    window.localStorage.setItem("ql-read:test-lesson", "0,1,2");
    render(<Sized checks={untried} />);
    expect(button(0)).toHaveTextContent(label);
    await user.click(button(0));
    expect(openOnes()).toEqual([1]);
  });

  it("says at a chapter's foot how much is unread after it, and not what is unread before it", () => {
    render(<Sized />);
    expect(chapter(0)).toHaveTextContent("Chapter 1 of 3 · about 16 min left after this one");
    expect(chapter(1)).toHaveTextContent("Chapter 2 of 3 · about 10 min left after this one");
    // A reader who jumped to the last chapter has nothing after it, whatever they skipped.
    expect(chapter(2)).toHaveTextContent(/Chapter 3 of 3$/);
  });

  it("leaves a chapter already read out of what is left after this one", () => {
    window.localStorage.setItem("ql-read:test-lesson", "2");
    render(<Sized />);
    expect(chapter(0)).toHaveTextContent("Chapter 1 of 3 · about 6 min left after this one");
    expect(chapter(1)).toHaveTextContent(/Chapter 2 of 3$/);
  });

  it.each([
    ["en", "Completed · about 20 min · 5 notebooks to practice in"],
    ["es", "Completada · cerca de 20 min · 5 cuadernos para practicar"],
  ])("tells a learner who marked the lesson complete how long it is, not what is left (%s)", (locale, line) => {
    window.localStorage.setItem("qc:locale", locale);
    window.localStorage.setItem("qc:section:test-lesson", "1");
    render(<Sized />);
    expect(length()).toHaveTextContent(line);
    expect(chapter(0)).toHaveTextContent(locale === "en" ? /Chapter 1 of 3$/ : /Capítulo 1 de 3$/);
  });

  it("links the notebooks that practise a chapter at its foot, with their size", () => {
    render(<Sized />);
    expect(chapter(0).querySelector("[data-chapter-practice]")).toBeNull();
    const items = [...chapter(1).querySelectorAll("[data-chapter-practice] li")];
    expect(items.map((li) => li.textContent)).toEqual([
      "Measurement & Statistics2 exercises · about 25 min",
      // Hours once minutes stop being easy to picture, and where it runs.
      "Local one1 exercise · about 3 h · runs on your own machine",
    ]);
    expect(items[0].querySelector("a")).toHaveAttribute("href", "/lab/lab/index.html?path=04-stats.ipynb");
    // It comes before the control that ends the chapter.
    expect(
      items[0].compareDocumentPosition(button(1)) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("counts notebooks, not a minute of reading, on the row that lists them all", () => {
    const { rerender } = render(<Sized notebooks={5} />);
    expect(chapter(2).querySelector("[data-chapter-meta]")).toHaveTextContent(/^5 notebooks · about 3 h$/);
    // A setup chapter links one notebook: it is still reading.
    rerender(<Sized notebooks={1} />);
    expect(chapter(2).querySelector("[data-chapter-meta]")).toHaveTextContent(/^10 min$/);
  });

  it("shows the minutes on every row at any width, inside the control's name", () => {
    render(<Sized />);
    const meta = chapter(1).querySelector("[data-chapter-meta]")!;
    expect(meta.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    expect(meta.closest("button")).toHaveAccessibleName(/Measurement.*6 min.*Not read yet/);
  });
});

describe("the pinned heading", () => {
  const head = (i: number) => chapter(i).querySelector<HTMLElement>("[data-chapter-heading]")!;
  const scroll = () => act(() => void window.dispatchEvent(new Event("scroll")));

  it("is marked while its chapter is scrolled behind it, and keeps its height so the text does not jump", () => {
    render(<Lesson />);
    expect(head(0)).not.toHaveAttribute("data-pinned");
    pin(0, -1600);
    scroll();
    expect(head(0)).toHaveAttribute("data-pinned");
    expect(head(0).style.height).toBe("60px");
    pin(0, 117);
    scroll();
    expect(head(0)).not.toHaveAttribute("data-pinned");
    expect(head(0).style.height).toBe("");
  });

  it("is let go when its chapter closes", async () => {
    const user = userEvent.setup();
    render(<Lesson />);
    pin(0, -1600);
    scroll();
    await user.click(screen.getByRole("button", { name: /The qubit/ }));
    expect(head(0)).not.toHaveAttribute("data-pinned");
    expect(head(0).style.height).toBe("");
  });
});
