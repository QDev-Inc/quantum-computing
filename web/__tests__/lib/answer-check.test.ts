import { canMark, mark, optionOrder, parseCheck, readNumber, type AnswerCheck } from "@/lib/answer-check";

const choice = parseCheck(
  { type: "choice", options: [{ text: "a", correct: true }, { text: "b", why: "not b" }, { text: "c", why: "not c" }] },
  "q",
);
const multi = parseCheck(
  { type: "multi", options: [{ text: "a", correct: true }, { text: "b", correct: true }, { text: "c", why: "not c" }] },
  "q",
);
const number = parseCheck(
  {
    type: "number",
    fields: [{ label: "P(0)", answer: 0.75, tolerance: 0.005 }, { label: "Shots", answer: 1000 }],
    misses: [{ values: [0.25, 1000], why: "That is P(1)." }],
  },
  "q",
) as Extract<AnswerCheck, { type: "number" }>;

describe("parseCheck", () => {
  const wrong = { text: "x", why: "no" };
  const right = { text: "y", correct: true };
  it.each([
    [undefined, /needs a "check"/],
    [{ type: "text" }, /must be "choice", "multi" or "number"/],
    [{ type: "choice", options: [right, wrong] }, /3 to 6 options/],
    [{ type: "choice", options: [right, wrong, { text: "z" }] }, /needs "why"/],
    [{ type: "choice", options: [{ ...right, why: "?" }, wrong, { text: "z", why: "no" }] }, /takes no "why"/],
    [{ type: "choice", options: [right, { text: "z", correct: true }, wrong] }, /exactly one option/],
    [{ type: "choice", options: [right, wrong, wrong] }, /same text/],
    [{ type: "multi", options: [right, { text: "z", correct: true }, { text: "w", correct: true }] }, /some are not/],
    [{ type: "number", fields: [] }, /1 to 4 number fields/],
    [{ type: "number", fields: [{ label: "p", answer: 0.5 }] }, /needs a "tolerance"/],
    [{ type: "number", fields: [{ label: "p", answer: 2 }], misses: [{ values: [2], why: "x" }] }, /is a right answer/],
  ])("refuses %j", (data, message) => {
    expect(() => parseCheck(data, "q")).toThrow(message);
  });
});

describe("readNumber", () => {
  it.each([
    ["0.5", 0.5], [".5", 0.5], ["0,5", 0.5], ["1/2", 0.5], ["50%", 0.5], ["50 %", 0.5], ["−1", -1], ["3e-4", 3e-4],
    ["cos(pi/6)^2", 0.75], ["cos(π/6)**2", 0.75], ["1/√2", Math.SQRT1_2], ["sqrt(2)/2", Math.SQRT1_2], ["1/sqrt2", Math.SQRT1_2],
    ["-(1+2)*3", -9], ["2^-2", 0.25], ["-2^2", -4], [" 12 ", 12], ["2 × 3", 6],
    ["90°", 90], ["120 °", 120], ["$140", 140], ["140 $", 140], ["-$5", -5], ["80 000", 80000], ["1 234 567,5", 1234567.5],
  ])("reads %s", (text, value) => {
    expect(readNumber(text).some((v) => Math.abs(v - value) < 1e-12)).toBe(true);
  });
  it("keeps both readings of a separator", () => {
    expect(readNumber("1,000").sort()).toEqual([1, 1000]);
    expect(readNumber("1.000").sort()).toEqual([1, 1000]);
    expect(readNumber("80,000")).toContain(80000);
    expect(readNumber("1,234,567")).toEqual([1234567]);
    // A leading zero is never a thousand.
    expect(readNumber("0.001")).toEqual([0.001]);
    expect(readNumber("0,001")).toEqual([0.001]);
  });
  it.each(["", "half", "1/0", "1 2", "0 001", "$", "°", "(1", "1)", "alert(1)", "constructor", "__proto__", "0.5 or 1", "sqrt(-1)", "1".repeat(80)])(
    "does not read %j as a number",
    (text) => expect(readNumber(text)).toEqual([]),
  );
});

describe("mark", () => {
  it("marks a choice, with the reason for a wrong one", () => {
    expect(mark(choice, { picks: [0] })).toEqual({ correct: true, whys: [] });
    expect(mark(choice, { picks: [2] })).toEqual({ correct: false, whys: ["not c"] });
  });
  it("needs every right option of a multi, and no wrong one", () => {
    expect(mark(multi, { picks: [1, 0] }).correct).toBe(true);
    expect(mark(multi, { picks: [0] })).toEqual({ correct: false, whys: [] });
    expect(mark(multi, { picks: [0, 1, 2] })).toEqual({ correct: false, whys: ["not c"] });
  });
  it("marks each number box, and names a known miss", () => {
    expect(mark(number, { entries: ["3/4", "1,000"] })).toEqual({ correct: true, fields: [true, true], whys: [] });
    expect(mark(number, { entries: ["0.25", "1000"] })).toEqual({ correct: false, fields: [false, true], whys: ["That is P(1)."] });
    expect(mark(number, { entries: ["0.76", "1001"] })).toEqual({ correct: false, fields: [false, false], whys: [] });
  });
  it("refuses to mark an empty or unreadable attempt", () => {
    expect(canMark(choice, { picks: [] })).toBe(false);
    expect(canMark(choice, { picks: [0, 1] })).toBe(false);
    expect(canMark(choice, { picks: [9] })).toBe(false);
    expect(canMark(multi, { picks: [] })).toBe(false);
    expect(canMark(number, { entries: ["0.75", ""] })).toBe(false);
    expect(canMark(number, { entries: ["0.75", "lots"] })).toBe(false);
    expect(canMark(number, { picks: [0] })).toBe(false);
  });
});

describe("optionOrder", () => {
  it("is a fixed permutation of the options that moves with the turn", () => {
    const order = optionOrder("quiz:a", 4);
    expect([...order].sort()).toEqual([0, 1, 2, 3]);
    expect(optionOrder("quiz:a", 4)).toEqual(order);
    const turns = new Set(Array.from({ length: 12 }, (_, t) => optionOrder("quiz:a", 4, t).join()));
    expect(turns.size).toBeGreaterThan(4);
  });
  it("puts the first-written option in every place about equally often", () => {
    const seen = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) seen[optionOrder(`quiz:card-${i}`, 4).indexOf(0)]++;
    for (const n of seen) expect(Math.abs(n - 1000)).toBeLessThan(150);
  });
});
