/**
 * @jest-environment jsdom
 */
import {
  MAX_KEPT_CODE,
  MAX_KEPT_ENTRIES,
  clearKept,
  keptKey,
  loadKeptMark,
  loadKeptPick,
  loadKeptSource,
  parseKeptMark,
  parseKeptPick,
  parseKeptSource,
  restoreGate,
  fitHash,
  sourceHash,
  writeKeptMark,
  writeKeptPick,
  writeKeptSource,
} from "@/lib/kept-work";
import { parseCheck } from "@/lib/answer-check";
import { gradeCard } from "@/lib/review-store";
import { choice, multi, number } from "../_support/marked";

const DAY = 86_400_000;
const H = sourceHash("fence");

describe("kept-work", () => {
  beforeEach(() => localStorage.clear());

  it("stores under ql-keep, outside the qc:* progress that syncs", () => {
    writeKeptPick("predict", "p1", H, { pick: [1], correct: true });
    writeKeptSource("challenge", "c1", H, { code: "H 0", solved: false });
    const keys = Object.keys(localStorage);
    expect(keys.sort()).toEqual(["ql-keep:anon:challenge:c1", "ql-keep:anon:predict:p1"]);
    expect(keys.some((k) => k.startsWith("qc:"))).toBe(false);
  });

  it("round-trips a pick and a source", () => {
    writeKeptPick("predict", "p1", H, { pick: [3, 0, 3], correct: false });
    expect(parseKeptPick(localStorage.getItem(keptKey("predict", "p1")!), H, 4)).toEqual({
      pick: [0, 3],
      correct: false,
    });
    writeKeptSource("debug", "d1", H, { code: "X 0\nH 1", solved: true });
    expect(parseKeptSource(localStorage.getItem(keptKey("debug", "d1")!), H)).toEqual({
      code: "X 0\nH 1",
      solved: true,
    });
  });

  it.each([
    ["nothing", null],
    ["empty", ""],
    ["not JSON", "{oops"],
    ["an array", "[1]"],
    ["a string", '"x"'],
    ["another version", JSON.stringify({ v: 2, h: H, pick: [0], correct: true })],
    ["another fence", JSON.stringify({ v: 1, h: "other", pick: [0], correct: true })],
    ["no verdict", JSON.stringify({ v: 1, h: H, pick: [0] })],
    ["an empty pick", JSON.stringify({ v: 1, h: H, pick: [], correct: true })],
    ["a pick past the options", JSON.stringify({ v: 1, h: H, pick: [4], correct: true })],
    ["a negative pick", JSON.stringify({ v: 1, h: H, pick: [-1], correct: true })],
    ["a fractional pick", JSON.stringify({ v: 1, h: H, pick: [0.5], correct: true })],
    ["a text pick", JSON.stringify({ v: 1, h: H, pick: ["0"], correct: true })],
    ["too many picks", JSON.stringify({ v: 1, h: H, pick: Array(65).fill(0), correct: true })],
  ])("reads %s as no pick", (_name, raw) => {
    expect(parseKeptPick(raw, H, 4)).toBeNull();
  });

  it.each([
    ["not JSON", "<script>"],
    ["code that is not text", JSON.stringify({ v: 1, h: H, code: 7 })],
    ["another fence", JSON.stringify({ v: 1, h: "other", code: "H 0" })],
    ["code past the cap", JSON.stringify({ v: 1, h: H, code: "x".repeat(MAX_KEPT_CODE + 1) })],
    ["a value far past the cap", "x".repeat(MAX_KEPT_CODE * 3)],
  ])("reads %s as no source", (_name, raw) => {
    expect(parseKeptSource(raw, H)).toBeNull();
  });

  it("treats a missing solved flag as not solved", () => {
    expect(parseKeptSource(JSON.stringify({ v: 1, h: H, code: "H 0", solved: "yes" }), H)).toEqual({
      code: "H 0",
      solved: false,
    });
  });

  it("does not store text past the cap, and drops the older copy", () => {
    writeKeptSource("run", "r1", H, { code: "print(1)", solved: false });
    expect(localStorage.getItem(keptKey("run", "r1")!)).not.toBeNull();
    writeKeptSource("run", "r1", H, { code: "x".repeat(MAX_KEPT_CODE + 1), solved: false });
    expect(localStorage.getItem(keptKey("run", "r1")!)).toBeNull();
    // At the cap is still kept.
    writeKeptSource("run", "r1", H, { code: "x".repeat(MAX_KEPT_CODE), solved: false });
    expect(loadKeptSource("run", "r1", H)).toMatchObject({ kind: "restored" });
  });

  it("never stores an id that is not a plain identifier", () => {
    expect(keptKey("predict", "")).toBeNull();
    expect(keptKey("predict", "a".repeat(121))).toBeNull();
    expect(keptKey("predict", "a\nb")).toBeNull();
    writeKeptPick("predict", "", H, { pick: [0], correct: true });
    expect(localStorage.length).toBe(0);
  });

  it("keeps at most MAX_KEPT_ENTRIES records, dropping the oldest", () => {
    for (let i = 0; i < MAX_KEPT_ENTRIES + 5; i++) {
      writeKeptSource("run", `r${i}`, H, { code: `print(${i})`, solved: false }, 1_000 + i);
    }
    const keys = Object.keys(localStorage).filter((k) => k.startsWith("ql-keep:"));
    expect(keys).toHaveLength(MAX_KEPT_ENTRIES);
    expect(localStorage.getItem(keptKey("run", "r0")!)).toBeNull();
    expect(localStorage.getItem(keptKey("run", "r4")!)).toBeNull();
    expect(localStorage.getItem(keptKey("run", "r5")!)).not.toBeNull();
    expect(localStorage.getItem(keptKey("run", `r${MAX_KEPT_ENTRIES + 4}`)!)).not.toBeNull();
  });

  it("fitHash covers the parts given and nothing else", () => {
    expect(fitHash("H 0", "top-outcome")).toBe(fitHash("H 0", "top-outcome"));
    expect(fitHash("H 0", "top-outcome")).not.toBe(fitHash("X 0", "top-outcome"));
    expect(fitHash("H 0", undefined)).not.toBe(fitHash("H 0", 2));
    expect(fitHash(["H", "X"])).not.toBe(fitHash(["H"]));
  });

  it("a refused write drops the stored record, so an older version cannot come back", () => {
    writeKeptSource("challenge", "c1", H, { code: "old", solved: false });
    const refuse = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    writeKeptSource("challenge", "c1", H, { code: "new", solved: false });
    refuse.mockRestore();
    expect(localStorage.getItem(keptKey("challenge", "c1")!)).toBeNull();
    // This visit still has the newer text.
    expect(loadKeptSource("challenge", "c1", H)).toMatchObject({ value: { code: "new" } });
    // A later write that succeeds is the one that counts.
    writeKeptSource("challenge", "c1", H, { code: "newest", solved: false });
    expect(loadKeptSource("challenge", "c1", H)).toMatchObject({ value: { code: "newest" } });
    clearKept("challenge", "c1");
    expect(loadKeptSource("challenge", "c1", H)).toBeNull();
  });

  it("clearKept removes the record", () => {
    writeKeptSource("challenge", "c1", H, { code: "H 0", solved: false });
    clearKept("challenge", "c1");
    expect(localStorage.length).toBe(0);
    expect(loadKeptSource("challenge", "c1", H, "challenge:c1")).toBeNull();
  });

  describe("the restore gate", () => {
    it("shows a stored answer only for a graded card that is not due", () => {
      expect(restoreGate("predict:p1")).toBe("none");
      gradeCard("predict:p1", "good"); // graded today, due tomorrow
      expect(restoreGate("predict:p1")).toBe("show");
      expect(restoreGate("predict:p1", Date.now() + DAY)).toBe("due");
    });

    it("withholds a pick once its card is due, and when there is no card", () => {
      writeKeptPick("predict", "p1", H, { pick: [1], correct: true });
      expect(loadKeptPick("predict", "p1", H, 2, "predict:p1")).toBeNull();
      gradeCard("predict:p1", "good", Date.now() - DAY); // due today
      expect(loadKeptPick("predict", "p1", H, 2, "predict:p1")).toEqual({
        kind: "due",
        value: { pick: [1], correct: true },
      });
      gradeCard("predict:p1", "good"); // reviewed: due in six days
      expect(loadKeptPick("predict", "p1", H, 2, "predict:p1")).toEqual({
        kind: "restored",
        value: { pick: [1], correct: true },
      });
    });

    it("with no card, hands back a draft and withholds a solved version", () => {
      writeKeptSource("challenge", "c1", H, { code: "H 0", solved: false });
      expect(loadKeptSource("challenge", "c1", H, "challenge:c1")).toMatchObject({ kind: "restored" });
      writeKeptSource("challenge", "c1", H, { code: "H 0\nCNOT 0 1", solved: true });
      expect(loadKeptSource("challenge", "c1", H, "challenge:c1")).toMatchObject({ kind: "due" });
      gradeCard("challenge:c1", "good");
      expect(loadKeptSource("challenge", "c1", H, "challenge:c1")).toMatchObject({ kind: "restored" });
    });

    it("decides a graded editor from the card and the day the text was written, not the solved flag", () => {
      const now = Date.UTC(2026, 11, 20, 12);
      gradeCard("challenge:c1", "good", now); // due the next day
      // Written the day of the solve, flagged as a draft (an edit after the solve).
      writeKeptSource("challenge", "c1", H, { code: "H 0\nCNOT 0 1\n", solved: false }, now + 1000);
      const load = (at: number) => loadKeptSource("challenge", "c1", H, "challenge:c1", at);
      // Not due: shown, and marked as carried over from before the due day.
      expect(load(now + 2000)).toEqual({
        kind: "restored",
        value: { code: "H 0\nCNOT 0 1\n", solved: false },
        carried: true,
      });
      // Due: withheld, with the text available on request.
      expect(load(now + DAY)).toEqual({ kind: "due", value: { code: "H 0\nCNOT 0 1\n", solved: false } });
      // Text written on the due day is this review's own work.
      writeKeptSource("challenge", "c1", H, { code: "H 0\nX 1", solved: false }, now + DAY);
      expect(load(now + DAY + 1000)).toEqual({
        kind: "restored",
        value: { code: "H 0\nX 1", solved: false },
        carried: false,
      });
      // An editor with no card to grade always gets its text back.
      expect(loadKeptSource("challenge", "c1", H, undefined, now + 9 * DAY)).toMatchObject({ kind: "restored" });
    });

    it("a record with no usable time stamp counts as old", () => {
      const now = Date.UTC(2026, 11, 20, 12);
      gradeCard("challenge:c1", "good", now - DAY); // due today
      localStorage.setItem(keptKey("challenge", "c1")!, JSON.stringify({ v: 1, h: H, code: "H 0", t: "soon" }));
      expect(loadKeptSource("challenge", "c1", H, "challenge:c1", now)).toMatchObject({ kind: "due" });
    });

    it("drops a pick older than the card's last grade", () => {
      const now = Date.UTC(2026, 11, 20, 12);
      gradeCard("predict:p1", "again", now); // missed in the lesson
      writeKeptPick("predict", "p1", H, { pick: [0], correct: false }, now);
      expect(loadKeptPick("predict", "p1", H, 2, "predict:p1", now)).toMatchObject({ kind: "restored" });
      gradeCard("predict:p1", "good", now + DAY); // answered on /review
      expect(loadKeptPick("predict", "p1", H, 2, "predict:p1", now + DAY)).toBeNull();
      expect(loadKeptPick("predict", "p1", H, 2, "predict:p1", now + 3 * DAY)).toBeNull();
    });

    it("reading never writes to the review store", () => {
      gradeCard("predict:p1", "good");
      writeKeptPick("predict", "p1", H, { pick: [1], correct: true });
      const before = JSON.stringify(Object.entries(localStorage).sort());
      loadKeptPick("predict", "p1", H, 2, "predict:p1");
      loadKeptSource("challenge", "c1", H, "challenge:c1");
      expect(JSON.stringify(Object.entries(localStorage).sort())).toBe(before);
    });
  });
});

describe("a marked question's kept answer", () => {
  const checks = { choice: parseCheck(choice, "t"), multi: parseCheck(multi, "t"), number: parseCheck(number, "t") };
  const raw = (over: object) => JSON.stringify({ v: 1, h: H, ...over });
  beforeEach(() => localStorage.clear());

  it.each([
    ["choice", { attempt: { picks: [1] }, first: false }],
    ["multi", { attempt: { picks: [0, 1] }, first: true }],
    ["number", { attempt: { entries: ["1/2", "100"] }, first: true }],
    ["choice", { attempt: null, first: false }],
  ] as const)("round-trips a %s answer and how the first one went", (form, value) => {
    const kept = JSON.parse(JSON.stringify(value));
    gradeCard("quiz:q", "good");
    writeKeptMark("quiz:q", H, kept, Date.now() + 1000);
    expect(parseKeptMark(localStorage.getItem(keptKey("mark", "quiz:q")!), H, checks[form])).toEqual(value);
    expect(loadKeptMark("quiz:q", H, checks[form])).toMatchObject({ value });
  });

  it("withholds an answer once its card is due", () => {
    gradeCard("quiz:q", "good", Date.now() - DAY);
    writeKeptMark("quiz:q", H, { attempt: { picks: [0] }, first: true }, Date.now() - DAY + 1000);
    expect(loadKeptMark("quiz:q", H, checks.choice)).toMatchObject({ kind: "due" });
  });

  it.each([
    ["not JSON", "{oops"],
    ["no answer and no result", raw({})],
    ["a result that is not a word it writes", raw({ pick: [0], first: "maybe" })],
    ["an option the question does not have", raw({ pick: [9], first: true })],
    ["a pick that is not a number", raw({ pick: ["0"], first: true })],
    ["text for a question with options", raw({ entries: ["1"], first: true })],
    ["another version of the question", JSON.stringify({ v: 1, h: "other", pick: [0], first: true })],
  ])("reads %s as no answer", (_name, stored) => {
    expect(parseKeptMark(stored, H, checks.choice)).toBeNull();
  });
});
