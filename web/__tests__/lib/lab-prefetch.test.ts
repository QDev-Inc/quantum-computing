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
    lab.labIntentHandlers[event]();
    jest.advanceTimersByTime(lab.INTENT_MS - 1);
    expect(links()).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(links()).toEqual([...lab.LAB_RUNTIME_FILES]);
  });

  it.each([
    ["onPointerMove", "onPointerLeave"],
    ["onFocus", "onBlur"],
  ] as const)("forgets %s when %s follows at once", (on, off) => {
    lab.labIntentHandlers[on]();
    lab.labIntentHandlers[off]();
    jest.runAllTimers();
    expect(links()).toEqual([]);
  });

  it("starts at once on a press, and only once per page", () => {
    lab.labIntentHandlers.onPointerDown();
    lab.labIntentHandlers.onPointerDown();
    lab.labIntentHandlers.onFocus();
    jest.runAllTimers();
    expect(links()).toEqual([...lab.LAB_RUNTIME_FILES]);
  });

  it.each([{ saveData: true }, { effectiveType: "2g" }, { effectiveType: "slow-2g" }])(
    "never starts early on %j",
    (c) => {
      connection(c);
      lab.labIntentHandlers.onPointerDown();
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
