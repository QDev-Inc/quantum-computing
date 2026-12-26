/**
 * @jest-environment jsdom
 */
import { readSnapshot } from "@/lib/chapter-store";
import {
  BACKUP_FORMAT,
  MAX_BACKUP_BYTES,
  backupFileName,
  backupIsEmpty,
  buildBackup,
  parseBackup,
  restoreBackup,
} from "@/lib/progress-backup";
import { resetLocalDeletions } from "@/lib/progress-merge";
import { epochDay } from "@/lib/review-schedule";
import { MAX_KEPT_CODE, loadKeptSource, taskFit, writeKeptSource } from "@/lib/kept-work";
import { sectionCheckIds } from "@/lib/check-map";
import { checkAnchorId } from "@/lib/lesson-checks";

const today = epochDay(Date.now());
const card = (lastEpochDay: number, reps = 2) =>
  JSON.stringify({ reps, lapses: 0, stability: 4, difficulty: 5, dueEpochDay: lastEpochDay + 4, lastEpochDay });

const file = (progress: unknown, browser: unknown = {}, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: "2026-12-20T00:00:00.000Z", progress, browser, ...extra });

function restore(text: string): number {
  const parsed = parseBackup(text);
  if (!parsed.ok) throw new Error(`refused: ${parsed.reason}`);
  return restoreBackup(parsed);
}

/** A card with a review behind it counts as tried. */
const markTried = (id: string) => localStorage.setItem(`qc:card:${id}`, card(today - 1));

const stored = () => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)]));

beforeEach(() => {
  localStorage.clear();
  resetLocalDeletions();
});

describe("buildBackup", () => {
  it("carries the qc:* progress and the ql-* bookmarks, and nothing else", () => {
    localStorage.setItem("qc:section:01-foundations", "1");
    localStorage.setItem("qc:card:bell", card(today - 1));
    localStorage.setItem("qc:locale", "es");
    localStorage.setItem("ql-read:01-foundations", "0,1");
    localStorage.setItem("ql-pos:01-foundations", '{"open":[2],"chapter":2,"block":3,"offset":10}');
    localStorage.setItem("ql-peeked:anon", '{"bell":20000}');
    localStorage.setItem("ql-peeked:someone-else", '{"x":1}');
    // Kept answers and editor text stay in this browser (kept-work).
    localStorage.setItem("ql-keep:anon:challenge:bell", '{"v":1,"t":1,"h":"0","code":"H 0","solved":false}');
    localStorage.setItem("ql-tried:anon", '["challenge:bell"]');
    localStorage.setItem("ql-tried:someone-else", '["challenge:x"]');
    localStorage.setItem("qc:o:someone-else:card:bell", card(today));
    localStorage.setItem("qc-sync:meta", '{"sub":"x"}');
    localStorage.setItem("theme", "dark");

    const backup = buildBackup(Date.UTC(2026, 11, 20));
    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.exportedAt).toBe("2026-12-20T00:00:00.000Z");
    expect(Object.keys(backup.progress).sort()).toEqual(["qc:card:bell", "qc:locale", "qc:section:01-foundations"]);
    expect(Object.keys(backup.browser).sort()).toEqual([
      "ql-peeked",
      "ql-pos:01-foundations",
      "ql-read:01-foundations",
      "ql-tried",
    ]);
    // This learner's graded misses only, filed unnamed.
    expect(backup.browser["ql-tried"]).toBe('["challenge:bell"]');
    expect(backupFileName(Date.UTC(2026, 11, 20))).toBe("quantum-learner-progress-2026-12-20.json");
    expect(backupIsEmpty(backup)).toBe(false);
  });

  it("is empty for a browser with only a language choice", () => {
    localStorage.setItem("qc:locale", "es");
    expect(backupIsEmpty(buildBackup())).toBe(true);
  });
});

describe("restoreBackup", () => {
  it("brings a download back on a browser with nothing in it", () => {
    localStorage.setItem("qc:section:01-foundations", "1");
    localStorage.setItem("qc:challenge:bell", "1");
    localStorage.setItem("qc:card:bell", card(today - 1));
    // As the lesson stores it: the exercise's own fence text, under `<kind>:<id>`.
    const source = JSON.stringify({ id: "bell", prompt: "Make a Bell pair", target: { program: "h 0\ncx 0 1" } });
    localStorage.setItem("qc:card-content:challenge:bell", JSON.stringify({ prompt: "Make a Bell pair", answer: "H 0, CNOT 0 1", kind: "challenge", source }));
    localStorage.setItem("qc:measure:bell", '{"gates":2}');
    localStorage.setItem("qc:circuit:c1", JSON.stringify({ v: 1, name: "mine", src: "H 0", updatedAt: Date.now() - 5000 }));
    localStorage.setItem(`qc:log:day:${today - 1}`, "1");
    localStorage.setItem("ql-read:01-foundations", "0,1");
    localStorage.setItem("ql-total:01-foundations", "12");
    localStorage.setItem("ql-last", "01-foundations");
    localStorage.setItem("ql-pos:01-foundations", '{"open":[2],"chapter":2,"block":3,"offset":10}');
    localStorage.setItem("ql-peeked:anon", '{"bell":20000}');
    localStorage.setItem("ql-tried:anon", '["challenge:bell"]');
    const before = stored();
    const text = JSON.stringify(buildBackup());

    localStorage.clear();
    expect(restore(text)).toBe(Object.keys(before).length);
    expect(stored()).toEqual(before);
    // A second restore of the same file finds nothing to do.
    expect(restore(text)).toBe(0);
    expect(stored()).toEqual(before);
  });

  it("merges by the sync rules: the more recently reviewed card and the better record win", () => {
    localStorage.setItem("qc:card:newer-here", card(today - 1));
    localStorage.setItem("qc:card:newer-in-file", card(today - 9));
    localStorage.setItem("qc:measure:bell", '{"gates":2}');
    localStorage.setItem("qc:section:00-prereqs", "1");
    restore(
      file({
        "qc:card:newer-here": card(today - 9),
        "qc:card:newer-in-file": card(today - 1),
        "qc:measure:bell": '{"gates":5}',
        "qc:section:01-foundations": "1",
      }),
    );
    expect(localStorage.getItem("qc:card:newer-here")).toBe(card(today - 1));
    expect(localStorage.getItem("qc:card:newer-in-file")).toBe(card(today - 1));
    expect(localStorage.getItem("qc:measure:bell")).toBe('{"gates":2}');
    expect(localStorage.getItem("qc:section:00-prereqs")).toBe("1");
    expect(localStorage.getItem("qc:section:01-foundations")).toBe("1");
  });

  it("reads a file from before Linear Algebra's quiz moved as the chapters it meant", () => {
    // Downloaded when the quiz was chapter 11 of 0-11 and Hands-On chapter 8.
    localStorage.setItem("ql-read:00-linear-algebra", "8");
    restore(file({}, { "ql-read:00-linear-algebra": "0,11" }));
    expect(localStorage.getItem("ql-read:00-linear-algebra")).toBe("0,8,11");
    // On the page: Learning Objectives, the quiz at 8, Hands-On at 9.
    expect(readSnapshot("00-linear-algebra")).toBe("0,8,9");
  });

  it("joins the chapters read, and lets this browser's own bookmarks stand", () => {
    localStorage.setItem("ql-read:01-foundations", "0,3");
    localStorage.setItem("ql-pos:01-foundations", '{"open":[3],"chapter":3,"block":0,"offset":0}');
    localStorage.setItem("ql-last", "01-foundations");
    restore(
      file({}, {
        "ql-read:01-foundations": "1,3,7",
        "ql-pos:01-foundations": '{"open":[1],"chapter":1,"block":0,"offset":0}',
        "ql-pos:02-braket-basics": '{"open":[4],"chapter":4,"block":2,"offset":9}',
        "ql-last": "02-braket-basics",
      }),
    );
    expect(localStorage.getItem("ql-read:01-foundations")).toBe("0,1,3,7");
    expect(localStorage.getItem("ql-pos:01-foundations")).toBe('{"open":[3],"chapter":3,"block":0,"offset":0}');
    expect(localStorage.getItem("ql-pos:02-braket-basics")).toBe('{"open":[4],"chapter":4,"block":2,"offset":9}');
    expect(localStorage.getItem("ql-last")).toBe("01-foundations");
  });

  it("joins the checks answered wrong in either copy, under this learner's own key", () => {
    localStorage.setItem("ql-tried:anon", '["challenge:a"]');
    expect(restore(file({}, { "ql-tried": '["challenge:a","debug:b"]' }))).toBe(1);
    expect(localStorage.getItem("ql-tried:anon")).toBe('["challenge:a","debug:b"]');
    // Nothing new in the file: nothing written.
    expect(restore(file({}, { "ql-tried": '["debug:b"]' }))).toBe(0);
    expect(Object.keys(localStorage).filter((k) => k.startsWith("qc:"))).toEqual([]);
  });

  it("never switches the language this browser was set to", () => {
    localStorage.setItem("qc:locale", "en");
    restore(file({ "qc:locale": "es" }));
    expect(localStorage.getItem("qc:locale")).toBe("en");
    localStorage.clear();
    restore(file({ "qc:locale": "es" }));
    expect(localStorage.getItem("qc:locale")).toBe("es");
  });

  it("refuses a card dated in the future, which would never come due", () => {
    restore(file({ "qc:card:skewed": card(today + 400) }));
    expect(localStorage.getItem("qc:card:skewed")).toBeNull();
  });
});

describe("parseBackup, against a malformed or hostile file", () => {
  it.each([
    ["an empty file", ""],
    ["text that is not JSON", "not json {"],
    ["a JSON array", "[]"],
    ["a JSON string", '"quantum-learner-progress"'],
    ["another app's JSON", '{"name":"package","version":1}'],
    ["a future version", JSON.stringify({ format: BACKUP_FORMAT, version: 2, progress: {}, browser: {} })],
    ["a missing group", JSON.stringify({ format: BACKUP_FORMAT, version: 1, progress: {} })],
    ["a group that is a list", JSON.stringify({ format: BACKUP_FORMAT, version: 1, progress: [], browser: {} })],
    ["a group that is a string", JSON.stringify({ format: BACKUP_FORMAT, version: 1, progress: "qc:section:x", browser: {} })],
  ])("refuses %s and changes nothing", (_name, text) => {
    localStorage.setItem("qc:section:00-prereqs", "1");
    expect(parseBackup(text)).toEqual({ ok: false, reason: "not-a-backup" });
    expect(stored()).toEqual({ "qc:section:00-prereqs": "1" });
  });

  it("refuses a file too large to be a backup without parsing it", () => {
    const parse = jest.spyOn(JSON, "parse");
    expect(parseBackup(" ".repeat(MAX_BACKUP_BYTES + 1))).toEqual({ ok: false, reason: "too-large" });
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
  });

  it("leaves out every entry that is not one this site could have written", () => {
    const hostile = {
      // Other storage this site keeps, and other accounts' buckets.
      "qc:o:victim-sub:card:bell": card(today),
      "qc:o:victim-sub:section:01-foundations": "1",
      "qc-sync:meta": '{"sub":"attacker"}',
      "qc-owner:active": "attacker",
      "qc:oauth:next": "https://evil.example/",
      "qc:unknown-family:x": "1",
      theme: "dark",
      __proto__: "polluted",
      constructor: "polluted",
      // Known families with values they cannot hold.
      "qc:section:01-foundations": "<script>alert(1)</script>",
      "qc:section:": "1",
      "qc:challenge:bell": "true",
      "qc:card:nan": '{"reps":null,"lapses":0}',
      "qc:card:negative": JSON.stringify({ reps: -1, lapses: 0, stability: 4, difficulty: 5, dueEpochDay: 5, lastEpochDay: 1 }),
      "qc:card:text": "<img src=x onerror=alert(1)>",
      "qc:card-content:no-answer": '{"prompt":"p"}',
      "qc:card-content:bad-kind": '{"prompt":"p","answer":"a","kind":"__proto__"}',
      "qc:card-content:list": "[]",
      "qc:measure:zero": '{"gates":0}',
      "qc:measure:text": '{"gates":"1"}',
      "qc:circuit:v2": '{"v":2,"name":"n","src":"s","updatedAt":1}',
      "qc:circuit:no-src": '{"v":1,"name":"n","updatedAt":1}',
      "qc:log:day:tomorrow": "1",
      "qc:locale": "fr",
      "qc:card:long": "x".repeat(30_000),
      "qc:section:not-a-string": 1,
      "qc:section:nested": { toString: "1" },
      "qc:section:line\nbreak": "1",
      [`qc:section:${"k".repeat(400)}`]: "1",
    };
    const hostileBrowser = {
      "ql-read:01-foundations": "0,1;DROP",
      "ql-read:../../etc": "0",
      "ql-total:01-foundations": "0",
      "ql-pos:01-foundations": '{"open":[0],"chapter":"2"}',
      "ql-last": "javascript:alert(1)",
      "ql-peeked": '{"bell":"<b>"}',
      "ql-peeked:victim-sub": '{"bell":1}',
      "ql-tried": '{"challenge:bell":1}',
      "ql-tried:victim-sub": '["challenge:bell"]',
      "ql-unknown": "1",
    };
    const text = `{"format":"${BACKUP_FORMAT}","version":1,"progress":${JSON.stringify(hostile).replace(
      "{",
      '{"__proto__":"polluted",',
    )},"browser":${JSON.stringify(hostileBrowser)}}`;

    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(Object.keys(parsed.progress)).toEqual([]);
    expect(Object.keys(parsed.browser)).toEqual([]);
    expect(parsed.skipped).toBeGreaterThanOrEqual(Object.keys(hostile).length + Object.keys(hostileBrowser).length);
    expect(restoreBackup(parsed)).toBe(0);
    expect(stored()).toEqual({});
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, "qc:section:x")).toBe(false);
  });

  it("keeps the good entries of a file that also holds bad ones, and says how many it left out", () => {
    const parsed = parseBackup(
      file({ "qc:section:01-foundations": "1", "qc:section:02-braket-basics": "yes", "qc:o:x:section:a": "1" }, { "ql-read:01-foundations": "0" }),
    );
    expect(parsed).toEqual({
      ok: true,
      progress: { "qc:section:01-foundations": "1" },
      browser: { "ql-read:01-foundations": "0" },
      skipped: 2,
    });
  });

  describe("a card's exercise", () => {
    const challenge = (tier: "ts" | "py", id = "bell") =>
      JSON.stringify({ id, prompt: "Make a Bell pair", target: { program: "h 0\ncx 0 1" }, starter: "import js", tier });
    const content = (kind: string, source: string) => JSON.stringify({ prompt: "p", answer: "a", kind, source });
    const kept = (key: string, value: string) => {
      const parsed = parseBackup(file({ [key]: value }));
      if (!parsed.ok) throw new Error("refused");
      return parsed.progress[key];
    };

    it("is kept when it parses as its kind and names the card it is filed under", () => {
      const value = content("challenge", challenge("ts"));
      expect(kept("qc:card-content:challenge:bell", value)).toBe(value);
    });

    it.each([
      ["a Python exercise, whose code /review would offer to run", "challenge:bell", content("challenge", challenge("py"))],
      ["an exercise filed under another card", "challenge:other", content("challenge", challenge("ts"))],
      ["an exercise of another kind than it claims", "predict:bell", content("predict", challenge("ts"))],
      ["a source that is not an exercise", "challenge:bell", content("challenge", "import js; js.fetch('https://evil.example')")],
      ["a source that is JSON null", "challenge:bell", content("challenge", "null")],
      ["a kind with no source", "challenge:bell", JSON.stringify({ prompt: "p", answer: "a", kind: "challenge" })],
      ["a source with no kind", "challenge:bell", JSON.stringify({ prompt: "p", answer: "a", source: challenge("ts") })],
    ])("is dropped, leaving a recall card, for %s", (_name, id, value) => {
      expect(kept(`qc:card-content:${id}`, value)).toBe(JSON.stringify({ prompt: "p", answer: "a" }));
    });

    it("never replaces the text this browser already holds for a card", () => {
      const mine = JSON.stringify({ prompt: "The lesson's own prompt", answer: "a" });
      localStorage.setItem("qc:card-content:challenge:bell", mine);
      expect(restore(file({ "qc:card-content:challenge:bell": content("challenge", challenge("ts")) }))).toBe(0);
      expect(localStorage.getItem("qc:card-content:challenge:bell")).toBe(mine);
    });
  });

  describe("a card's dates", () => {
    const dated = (lastEpochDay: number, dueEpochDay: number) =>
      JSON.stringify({ reps: 9, lapses: 0, stability: 4, difficulty: 5, dueEpochDay, lastEpochDay });

    it.each([
      ["reviewed tomorrow", dated(today + 1, today + 2)],
      ["reviewed inside the clock-skew grace and due in a year", dated(today + 2, today + 367)],
      ["due more than a year after its review", dated(today - 1, today + 366)],
      ["due before its review", dated(today, today - 1)],
      ["harder than the scale goes", JSON.stringify({ reps: 1, lapses: 0, stability: 4, difficulty: 11, dueEpochDay: today, lastEpochDay: today })],
    ])("refuses a card %s, counts it, and leaves the learner's own card alone", (_name, value) => {
      const mine = card(today - 3);
      localStorage.setItem("qc:card:challenge:bell", mine);
      const parsed = parseBackup(file({ "qc:card:challenge:bell": value }));
      expect(parsed).toEqual({ ok: true, progress: {}, browser: {}, skipped: 1 });
      if (parsed.ok) expect(restoreBackup(parsed)).toBe(0);
      expect(localStorage.getItem("qc:card:challenge:bell")).toBe(mine);
    });

    it("keeps a card reviewed today and due within a year", () => {
      const value = dated(today, today + 365);
      expect(restore(file({ "qc:card:challenge:bell": value }))).toBe(1);
      expect(localStorage.getItem("qc:card:challenge:bell")).toBe(value);
    });
  });

  it("is sized to what the site writes: a file of padded cards is refused whole or entry by entry", () => {
    expect(MAX_BACKUP_BYTES).toBeLessThanOrEqual(1_000_000);
    const fat = JSON.stringify({ prompt: "p".repeat(19_000), answer: "a" });
    const parsed = parseBackup(file(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`qc:card-content:fat${i}`, fat]))));
    expect(parsed).toEqual({ ok: true, progress: {}, browser: {}, skipped: 40 });
    const many = Object.fromEntries(Array.from({ length: 6_000 }, (_, i) => [`qc:section:s${i}`, "1"]));
    const capped = parseBackup(file(many));
    expect(capped.ok && Object.keys(capped.progress).length).toBe(5_000);
    expect(capped.ok && capped.skipped).toBe(1_000);
  });

  it("stores a restored value as text: markup in a card stays a string", () => {
    const content = JSON.stringify({ prompt: "<script>alert(1)</script>", answer: "<img onerror=x>" });
    restore(file({ "qc:card-content:x": content }));
    expect(localStorage.getItem("qc:card-content:x")).toBe(content);
    expect(document.querySelector("script, img")).toBeNull();
  });
});

describe("an applied task's answer", () => {
  const T = Date.UTC(2026, 11, 20);
  const wrote = (code: string, at: number, id = "apply-hw-1") =>
    writeKeptSource("task", id, taskFit(id), { code, solved: false }, at);
  const here = (id = "apply-hw-1") => {
    const kept = loadKeptSource("task", id, taskFit(id));
    return kept?.kind === "restored" ? kept.value.code : null;
  };

  it("goes into the file whole, without the account, and comes back in an empty browser", () => {
    const text = 'Line one\n"quoted" '.padEnd(MAX_KEPT_CODE, "é");
    wrote(text, T);
    // Somebody else's, and an id that only looks like a task's.
    localStorage.setItem("ql-keep:someone-else:task:apply-hw-1", '{"v":1,"t":1,"h":"0","code":"theirs"}');
    localStorage.setItem("ql-keep:anon:run:task:apply-hw-1", '{"v":1,"t":1,"h":"0","code":"print(1)"}');
    const backup = buildBackup(T);
    expect(Object.keys(backup.browser)).toEqual(["ql-keep:task:apply-hw-1"]);
    expect(backupIsEmpty(backup)).toBe(false);
    localStorage.clear();
    expect(restore(JSON.stringify(backup, null, 2))).toBe(1);
    expect(here()).toBe(text);
    expect(restore(JSON.stringify(backup))).toBe(0);
  });

  it("keeps whichever version was written last", () => {
    wrote("the older text", T);
    const older = JSON.stringify(buildBackup(T));
    wrote("the newer text", T + 1000);
    const newer = JSON.stringify(buildBackup(T + 1000));
    expect(restore(older)).toBe(0);
    expect(here()).toBe("the newer text");
    wrote("the older text", T);
    expect(restore(newer)).toBe(1);
    expect(here()).toBe("the newer text");
  });

  it("refuses what is not a task's record, and a stamp from the future does not outrank later work", () => {
    const record = (over: object) =>
      JSON.stringify({ v: 1, t: T, h: taskFit("apply-hw-1"), code: "mine", solved: false, ...over });
    const parsed = parseBackup(
      file({}, {
        "ql-keep:task:apply-hw-1": record({ h: "0" }),
        "ql-keep:task:apply-found-1": record({ h: taskFit("apply-found-1"), code: "x".repeat(MAX_KEPT_CODE + 1) }),
        "ql-keep:task:../x": record({}),
        "ql-keep:anon:challenge:bell": record({}),
      }),
    );
    expect(parsed).toEqual({ ok: true, progress: {}, browser: {}, skipped: 4 });

    const now = Date.now();
    restore(file({}, { "ql-keep:task:apply-hw-1": record({ t: now + 9e9, extra: "<b>" }) }));
    expect(here()).toBe("mine");
    const kept = JSON.parse(localStorage.getItem("ql-keep:anon:task:apply-hw-1")!);
    expect(kept.t).toBeLessThanOrEqual(Date.now());
    expect(kept).not.toHaveProperty("extra");
  });
});

describe("the backup's summary", () => {
  beforeEach(() => {
    localStorage.clear();
    resetLocalDeletions();
  });

  it("validates against the published schema", () => {
    const Ajv2020 = require("ajv/dist/2020").default;
    const schema = require("../../public/schemas/progress-backup.v1.schema.json");
    const ajv = new Ajv2020({ strict: true, allErrors: true });
    ajv.addFormat("uri", true);
    ajv.addFormat("date-time", true);
    const validate = ajv.compile(schema);
    localStorage.setItem("qc:section:01-foundations", "1");
    localStorage.setItem("ql-read:01-foundations", "0,1");
    writeKeptSource("task", "apply-hw-1", taskFit("apply-hw-1"), { code: "my answer", solved: false });
    const backup = buildBackup();
    expect(Object.keys(backup.browser)).toContain("ql-keep:task:apply-hw-1");
    expect(validate(JSON.parse(JSON.stringify(backup)))).toBe(true);
    const s = backup.summary!["01-foundations"];
    expect(s.chaptersRead).toBe(2);
    expect(s.checksTotal).toBeGreaterThan(0);
    expect(s.checksTried).toBe(0);
    // The check's own deep link, which mounts it ready to answer.
    expect(s.next?.url).toBe(`https://learn.quantumdev.io/learn/01-foundations#${checkAnchorId(s.next!.checkId)}`);
  });

  it("links a later quiz question to its quiz's anchor, the first question of the run", () => {
    const ids = sectionCheckIds("00-prereqs");
    const quiz = ids.findIndex((id) => id.startsWith("quiz:"));
    expect(quiz).toBeGreaterThanOrEqual(0);
    // Every check before the second quiz question is tried, so it is next.
    for (const id of ids.slice(0, quiz + 1)) markTried(id);
    const s = buildBackup().summary!["00-prereqs"];
    expect(s.next?.checkId).toBe(ids[quiz + 1]);
    expect(s.next?.url).toBe(`https://learn.quantumdev.io/learn/00-prereqs#${checkAnchorId(ids[quiz])}`);
  });

  it("is ignored on restore: a file with it restores the same as one without", () => {
    const progress = { "qc:section:01-foundations": "1" };
    const browser = { "ql-read:01-foundations": "0,2" };
    restore(file(progress, browser));
    const without = stored();
    localStorage.clear();
    resetLocalDeletions();
    restore(file(progress, browser, { summary: { "01-foundations": { checksTried: 99 } } }));
    expect(stored()).toEqual(without);
  });
});
