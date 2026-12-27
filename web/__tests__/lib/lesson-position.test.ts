/**
 * @jest-environment jsdom
 */
import {
  arrivedByHistory,
  isWorthResuming,
  measurePosition,
  parsePosition,
  positionTop,
  readPosition,
  readingLine,
  resetArrivalForTests,
  writePosition,
} from "@/lib/lesson-position";

const rect = (top: number, height: number) =>
  ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

/** A lesson of chapters laid out by hand: jsdom has no layout of its own. */
function lesson(chapters: { top: number; open: boolean; blocks: [number, number][] }[]) {
  document.body.innerHTML = "";
  chapters.forEach((c, index) => {
    const section = document.createElement("section");
    section.dataset.chapterIndex = String(index);
    section.dataset.open = String(c.open);
    const body = document.createElement("div");
    body.setAttribute("data-chapter-body", "");
    const box = document.createElement("div");
    let bottom = c.top + 60;
    c.blocks.forEach(([top, height]) => {
      const block = document.createElement("p");
      block.getBoundingClientRect = () => rect(top, c.open ? height : 0);
      box.appendChild(block);
      if (c.open) bottom = top + height;
    });
    section.getBoundingClientRect = () => rect(c.top, bottom - c.top);
    body.appendChild(box);
    section.appendChild(body);
    document.body.appendChild(section);
  });
}

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("a block with parts, such as a quiz", () => {
  /** One chapter whose second block holds three questions at the given places. */
  const quiz = (top: number, questions: [number, number][]) => {
    lesson([{ top: top - 100, open: true, blocks: [[top - 40, 40], [top, questions.at(-1)![0] + questions.at(-1)![1] - top]] }]);
    const block = document.querySelectorAll("p")[1];
    questions.forEach(([t, h]) => {
      const part = document.createElement("span");
      part.setAttribute("data-place", "");
      part.getBoundingClientRect = () => rect(t, h);
      block.appendChild(part);
    });
    return block;
  };

  it("returns to the same question when the answers above it no longer take room", () => {
    // Answered, each question is 900px tall. The reading line is 100px into the third.
    quiz(-1900, [[-1850, 900], [-950, 900], [-50, 900]]);
    const at = measurePosition(document, 50)!;
    expect(at).toEqual({ chapter: 0, block: 1, part: 2, offset: 100 });
    // Unanswered they are 300px, so the third starts at 200 + 50 + 600.
    quiz(200, [[250, 300], [550, 300], [850, 300]]);
    expect(positionTop(at, document, 50)).toBe(850 - 50 + 100);
  });

  it("names no part while the line is still above the first one", () => {
    quiz(0, [[90, 300], [390, 300], [690, 300]]);
    expect(measurePosition(document, 50)).toEqual({ chapter: 0, block: 1, offset: 50 });
  });

  it("goes to the top of the block when it has something to show first, or no parts yet", () => {
    const block = quiz(200, [[250, 300], [550, 300], [850, 300]]);
    const first = document.createElement("span");
    first.setAttribute("data-place-first", "");
    block.appendChild(first);
    const at = { chapter: 0, block: 1, part: 2, offset: 100 };
    expect(positionTop(at, document, 50)).toBe(150);
    block.innerHTML = "";
    expect(positionTop(at, document, 50)).toBe(150);
  });

  it("is written and read back with its part", () => {
    writePosition("01-foundations", { open: [3], chapter: 3, block: 4, part: 2, offset: 10 });
    expect(readPosition("01-foundations")).toEqual({ open: [3], chapter: 3, block: 4, part: 2, offset: 10 });
    expect(parsePosition('{"open":[0],"chapter":1,"block":0,"part":-1,"offset":0}')).toBeNull();
  });
});

describe("parsePosition", () => {
  it("reads back what was written", () => {
    writePosition("01-foundations", { open: [3, 1], chapter: 3, block: 4, offset: 120.6 });
    expect(localStorage.getItem("ql-pos:01-foundations")).toBe('{"open":[1,3],"chapter":3,"block":4,"offset":121}');
    expect(readPosition("01-foundations")).toEqual({ open: [1, 3], chapter: 3, block: 4, offset: 121 });
  });

  it.each([
    ["nothing", ""],
    ["not JSON", "{open"],
    ["an array", "[1,2]"],
    ["a missing field", '{"open":[0],"chapter":1,"block":0}'],
    ["a negative chapter", '{"open":[0],"chapter":-1,"block":0,"offset":0}'],
    ["a fractional chapter", '{"open":[0],"chapter":1.5,"block":0,"offset":0}'],
    ["a chapter past any lesson", '{"open":[0],"chapter":9999,"block":0,"offset":0}'],
    ["a block below -1", '{"open":[0],"chapter":1,"block":-2,"offset":0}'],
    ["an open list of strings", '{"open":["0"],"chapter":1,"block":0,"offset":0}'],
    ["an offset that is not a number", '{"open":[0],"chapter":1,"block":0,"offset":"12"}'],
    ["an offset out of range", '{"open":[0],"chapter":1,"block":0,"offset":1e9}'],
  ])("refuses %s", (_name, raw) => {
    expect(parsePosition(raw)).toBeNull();
  });

  it("is worth resuming only past the first block of the first chapter", () => {
    expect(isWorthResuming({ open: [0], chapter: 0, block: -1, offset: 30 })).toBe(false);
    expect(isWorthResuming({ open: [0], chapter: 0, block: 0, offset: 30 })).toBe(false);
    expect(isWorthResuming({ open: [0], chapter: 0, block: 2, offset: 0 })).toBe(true);
    expect(isWorthResuming({ open: [], chapter: 3, block: -1, offset: 0 })).toBe(true);
  });
});

describe("measurePosition and positionTop", () => {
  it("names the block at the reading line and how far into it the reader is", () => {
    lesson([
      { top: -900, open: false, blocks: [[0, 0]] },
      { top: -840, open: true, blocks: [[-780, 400], [-380, 500], [120, 300]] },
      { top: 430, open: false, blocks: [] },
    ]);
    // The line is at 57: block 1 of chapter 1 spans -380..120.
    expect(measurePosition(document, 57)).toEqual({ chapter: 1, block: 1, offset: 437 });
  });

  it("names the chapter's own row when the reader is at a closed chapter", () => {
    lesson([
      { top: -100, open: false, blocks: [] },
      { top: -40, open: false, blocks: [] },
      { top: 20, open: false, blocks: [] },
    ]);
    expect(measurePosition(document, 0)).toEqual({ chapter: 1, block: -1, offset: 40 });
  });

  it("is null where there are no chapters", () => {
    expect(measurePosition(document, 0)).toBeNull();
  });

  it("gives the page offset that puts the place back at the line", () => {
    lesson([
      { top: 300, open: false, blocks: [] },
      { top: 360, open: true, blocks: [[420, 400], [820, 500]] },
    ]);
    Object.defineProperty(window, "scrollY", { value: 1000, configurable: true });
    // Block 1 is 820px down the viewport: scroll so it sits 50px above the line at 57.
    expect(positionTop({ chapter: 1, block: 1, offset: 50 }, document, 57)).toBe(1000 + 820 - 57 + 50);
    // A block that no longer exists falls back to the top of its chapter.
    expect(positionTop({ chapter: 1, block: 9, offset: 50 }, document, 57)).toBe(1000 + 360 - 57);
    expect(positionTop({ chapter: 7, block: 0, offset: 0 }, document, 57)).toBeNull();
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  });
});

describe("arrivedByHistory", () => {
  it("is false for a plain visit", () => {
    resetArrivalForTests();
    expect(arrivedByHistory()).toBe(false);
  });

  it("is true after the back or forward button, once", () => {
    resetArrivalForTests();
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(arrivedByHistory()).toBe(true);
    expect(arrivedByHistory()).toBe(false);
  });

  it("is false when a link was followed after moving through history", () => {
    resetArrivalForTests();
    window.dispatchEvent(new PopStateEvent("popstate"));
    document.body.click();
    expect(arrivedByHistory()).toBe(false);
  });

  it("is true for a reload of this page, and only for the page that was reloaded", () => {
    const entries = jest.fn(() => [{ type: "reload", name: window.location.href }]);
    Object.defineProperty(performance, "getEntriesByType", { value: entries, configurable: true });
    resetArrivalForTests();
    expect(arrivedByHistory()).toBe(true);
    // A later page in the same document was reached by a link.
    expect(arrivedByHistory()).toBe(false);
    entries.mockReturnValue([{ type: "reload", name: "http://localhost/somewhere-else" }]);
    resetArrivalForTests();
    expect(arrivedByHistory()).toBe(false);
    entries.mockReturnValue([{ type: "navigate", name: window.location.href }]);
    resetArrivalForTests();
    expect(arrivedByHistory()).toBe(false);
    entries.mockReturnValue([]);
  });
});

describe("a place kept before Linear Algebra's quiz moved up", () => {
  const LESSON = "00-linear-algebra";
  const KEY = `ql-pos:${LESSON}`;
  beforeEach(() => window.localStorage.clear());

  it("returns the reader to the same chapters and block", () => {
    // Written by the older page: Hands-On (8) at the reading line, the quiz (11) open too.
    window.localStorage.setItem(KEY, '{"open":[8,11],"chapter":8,"block":2,"offset":40}');
    expect(readPosition(LESSON)).toEqual({ open: [8, 9], chapter: 9, block: 2, offset: 40 });
  });

  it("is dropped when its chapter is gone, and forgets an open chapter that is gone", () => {
    window.localStorage.setItem(KEY, '{"open":[0,12],"chapter":12,"block":2,"offset":40}');
    expect(readPosition(LESSON)).toBeNull();
    window.localStorage.setItem(KEY, '{"open":[0,12],"chapter":0,"block":2,"offset":40}');
    expect(readPosition(LESSON)).toEqual({ open: [0], chapter: 0, block: 2, offset: 40 });
  });

  it("is written back in the same numbers", () => {
    writePosition(LESSON, { open: [9, 8], chapter: 8, block: 0, offset: 5 });
    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual({ open: [8, 11], chapter: 11, block: 0, offset: 5 });
    expect(readPosition(LESSON)).toEqual({ open: [8, 9], chapter: 8, block: 0, offset: 5 });
  });
});

describe("readingLine", () => {
  it("is the site header's height, whatever the page is", () => {
    expect(readingLine()).toBe(0);
    document.documentElement.style.setProperty("--site-nav-h", "101px");
    expect(readingLine()).toBe(101);
    document.documentElement.style.removeProperty("--site-nav-h");
  });
});
