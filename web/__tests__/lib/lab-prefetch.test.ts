/**
 * @jest-environment jsdom
 */
import { existsSync } from "node:fs";
import path from "node:path";

type Lab = typeof import("@/lib/lab-prefetch");

const links = () =>
  [...document.head.querySelectorAll('link[rel="prefetch"]')].map((l) => l.getAttribute("href"));

function connection(value: unknown) {
  Object.defineProperty(navigator, "connection", { value, configurable: true });
}

/** What the handlers read off a pointer event. */
const pointer = (pointerType: string, button = 0) => ({ pointerType, button });

describe("the lab's head start", () => {
  let lab: Lab;

  beforeEach(() => {
    jest.useFakeTimers();
    document.head.innerHTML = "";
    connection(undefined);
    jest.isolateModules(() => {
      lab = require("@/lib/lab-prefetch") as Lab;
    });
  });
  afterEach(() => jest.useRealTimers());

  it("asks for nothing until someone means to open a notebook", () => {
    jest.runAllTimers();
    expect(links()).toEqual([]);
  });

  it("does not listen for pointerenter, which a scroll under a resting mouse fires", () => {
    expect(Object.keys(lab.labIntentHandlers)).not.toContain("onPointerEnter");
    expect(Object.keys(lab.labIntentHandlers)).not.toContain("onMouseEnter");
  });

  it.each(["onPointerMove", "onFocus"] as const)("starts once %s has lasted", (event) => {
    lab.labIntentHandlers[event](pointer("mouse"));
    jest.advanceTimersByTime(lab.INTENT_MS - 1);
    expect(links()).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(links()).toEqual([...lab.LAB_RUNTIME_FILES]);
  });

  it.each([
    ["onPointerMove", "onPointerLeave"],
    ["onFocus", "onBlur"],
  ] as const)("forgets %s when %s follows at once", (on, off) => {
    lab.labIntentHandlers[on](pointer("mouse"));
    lab.labIntentHandlers[off]();
    jest.runAllTimers();
    expect(links()).toEqual([]);
  });

  it("starts at once on a press, and only once per page", () => {
    lab.labIntentHandlers.onPointerDown(pointer("mouse"));
    lab.labIntentHandlers.onPointerDown(pointer("mouse"));
    lab.labIntentHandlers.onFocus();
    jest.runAllTimers();
    expect(links()).toEqual([...lab.LAB_RUNTIME_FILES]);
  });

  // The browser reports the press before it knows whether this is a scroll.
  it.each(["touch", "pen"])("starts nothing for a %s that lands on the link, rests and scrolls away", (type) => {
    lab.labIntentHandlers.onPointerDown(pointer(type));
    lab.labIntentHandlers.onPointerMove(pointer(type));
    jest.advanceTimersByTime(lab.INTENT_MS * 2);
    lab.labIntentHandlers.onPointerLeave();
    jest.runAllTimers();
    expect(links()).toEqual([]);
  });

  it("starts nothing for a press of another mouse button", () => {
    lab.labIntentHandlers.onPointerDown(pointer("mouse", 2));
    jest.runAllTimers();
    expect(links()).toEqual([]);
  });

  it.each([{ saveData: true }, { effectiveType: "2g" }, { effectiveType: "slow-2g" }])(
    "never starts early on %j",
    (c) => {
      connection(c);
      lab.labIntentHandlers.onPointerDown(pointer("mouse"));
      lab.labIntentHandlers.onFocus();
      jest.runAllTimers();
      expect(links()).toEqual([]);
    },
  );

  it("names files the lab ships", () => {
    const root = path.join(__dirname, "..", "..", "public");
    // The lab is a build step; without it there is nothing to compare with.
    if (!existsSync(path.join(root, "lab"))) return;
    for (const file of lab.LAB_RUNTIME_FILES) expect([file, existsSync(path.join(root, file))]).toEqual([file, true]);
  });
});
