import fs from "fs";
import path from "path";
import { extractHeadings } from "@/lib/extract-headings";
import { PLACEMENT_QUIZ_HREF, STARTS } from "@/lib/start-here";
import { getSectionBySlug } from "@/lib/sections";

const guide = (file: string) => fs.readFileSync(path.join(process.cwd(), "..", "00-prereqs", file), "utf8");

describe("where to start", () => {
  it("offers three real lessons, by how much a reader can already do", () => {
    expect(STARTS.map((s) => s.canDo)).toEqual([0, 1, 2]);
    for (const { slug } of STARTS) expect(getSectionBySlug(slug)).toBeDefined();
  });

  it.each([
    ["en", "GUIDE.md", "Placement Quiz"],
    ["es", "GUIDE.es.md", "Cuestionario de ubicación"],
  ] as const)("links the placement quiz by the id its %s heading has", (locale, file, text) => {
    const heading = extractHeadings(guide(file)).find((h) => h.text === text);
    expect(heading).toBeDefined();
    expect(PLACEMENT_QUIZ_HREF[locale]).toBe(`/learn/00-prereqs#${heading!.slug}`);
  });

  it("says as many questions as the quiz has", () => {
    const quiz = /```quiz\n([\s\S]*?)```/.exec(guide("GUIDE.md"))!;
    expect(JSON.parse(quiz[1]).questions).toHaveLength(10);
  });
});
