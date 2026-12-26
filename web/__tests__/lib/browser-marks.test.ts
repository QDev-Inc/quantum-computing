/**
 * @jest-environment jsdom
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { markKeyFor, markKeys, readingKeys } from "@/lib/browser-marks";

beforeEach(() => localStorage.clear());

test("finds the reading marks, and one owner's marks only", () => {
  for (const k of ["ql-read:a", "ql-total:a", "ql-pos:a", "ql-last", "ql-tried:m1", "ql-peeked:m1", "ql-keep:m1:run:x", "ql-tried:m10", "ql-keep:m10:run:x", "ql-editor-plain"]) {
    localStorage.setItem(k, "1");
  }
  expect(readingKeys().sort()).toEqual(["ql-last", "ql-pos:a", "ql-read:a", "ql-total:a"]);
  expect(markKeys("m1").sort()).toEqual(["ql-keep:m1:run:x", "ql-peeked:m1", "ql-tried:m1"]);
  expect(markKeyFor("ql-keep:anon:run:anon-cell", "anon", "m1")).toBe("ql-keep:m1:run:anon-cell");
});

test("knows every ql- key the site writes, so deleting leaves none behind", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
    });
  const src = join(__dirname, "../../src");
  const written = new Set(
    files(src).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/(?:KEY|PREFIX)\s*=\s*"(ql-[a-z-]+:?)"/g)].map((m) => m[1])),
  );
  // Not learning: a display preference, and a note for one purchase in sessionStorage.
  const other = new Set(["ql-editor-plain", "ql-checkout"]);
  expect(written.size).toBeGreaterThan(8);
  for (const key of written) {
    if (other.has(key)) continue;
    localStorage.clear();
    const stored = ["ql-peeked", "ql-tried"].includes(key.replace(/:$/, "")) ? `${key.replace(/:$/, "")}:m1` : key === "ql-keep:" ? "ql-keep:m1:run:x" : `${key}${key.endsWith(":") ? "lesson" : ""}`;
    localStorage.setItem(stored, "1");
    expect([...readingKeys(), ...markKeys("m1")]).toEqual([stored]);
  }
});
