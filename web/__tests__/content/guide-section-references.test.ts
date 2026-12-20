import fs from "fs";
import path from "path";
import { getManifestSections } from "@/lib/manifest";
import { linkedSection, sectionName } from "@/lib/lesson-links";

const REPO_ROOT = path.resolve(__dirname, "../../..");

const guides = getManifestSections().flatMap((s) =>
  (["GUIDE.md", "GUIDE.es.md"] as const)
    .map((name) => ({ dirName: s.dirName, name, file: path.join(REPO_ROOT, s.dirName, name) }))
    .filter((g) => fs.existsSync(g.file)),
);
const cases = guides.map((g) => [`${g.dirName}/${g.name}`, g] as const);

/**
 * A section has two numbers. Its folder says one (05-quantum-chemistry) and
 * the sidebar, which counts by position with two on-ramps in front, says
 * another (06). Prose that says "module 05" therefore sends a reader to the
 * wrong row: 06-hybrid-jobs said it three times for Chemistry, where the
 * sidebar's 05 is Quantum ML, and 03-algorithms said "section 04" for a row
 * the sidebar gives to Algorithms itself.
 *
 * So a guide names a section, and this fails on a numbered one. The whole
 * file is read, fences included: a widget's prompt and hint are prose too.
 * A chapter of the SAME lesson ("section 4", no leading zero) is a different
 * thing and stays: those match the numbers in the lesson's own headings.
 */
describe("guides refer to sections by name", () => {
  const NUMBERED = /\b(modules?|sections?|módulos?|sección|secciones|lessons?|lección|lecciones)\s+0\d\b/i;

  it("finds every guide", () => {
    expect(guides.length).toBe(getManifestSections().length * 2);
  });

  it.each(cases)("%s has no numbered section reference", (_name, { file }) => {
    const hits = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .map((line, i) => ({ n: i + 1, match: NUMBERED.exec(line)?.[0] }))
      .filter((h) => h.match)
      .map((h) => `line ${h.n}: "${h.match}"`);
    expect(hits).toEqual([]);
  });

  it("catches the references this replaced", () => {
    for (const was of ["module 05", "section 04", "el módulo 05", "la sección 04", "Module 00"]) {
      expect(NUMBERED.test(was)).toBe(true);
    }
    // A chapter of the same lesson, numbered as its heading is.
    expect(NUMBERED.test("the whole story of section 4 in one gate")).toBe(false);
    expect(NUMBERED.test("la sección 4")).toBe(false);
  });

  // A folder name as plain text is the same wrong number, and the renderer
  // cannot help: it names a folder written as a code span or as a link, and
  // leaves prose alone. 05-quantum-chemistry listed its prerequisites as
  // "01-foundations, 02-hardware, 03-algorithms", which the sidebar calls
  // 02, 03 and 04. A longer path (`02-hardware/scripts/`) names a folder and
  // means it, and a fenced block is a command to type.
  const bareFolderNames = (markdown: string): string[] => {
    const prose = markdown
      .replace(/```[\s\S]*?```/g, "")
      .replace(/`[^`\n]*`/g, "")
      .replace(/\[[^\]]*\]\([^)\s]*\)/g, "");
    return getManifestSections()
      .map((s) => s.dirName)
      .filter((dirName) => new RegExp(`(?<![\\w/.-])${dirName}(?![\\w/-])`).test(prose));
  };

  it.each(cases)("%s has no section folder name as plain text", (_name, { file }) => {
    expect(bareFolderNames(fs.readFileSync(file, "utf8"))).toEqual([]);
  });

  it("catches a bare folder name and allows the forms the renderer names", () => {
    expect(bareFolderNames("- Completed: 01-foundations, 02-hardware")).toEqual([
      "01-foundations",
      "02-hardware",
    ]);
    expect(bareFolderNames("- Completado: 03-algorithms (especialmente QPE)")).toEqual(["03-algorithms"]);
    expect(bareFolderNames("- Completed: `01-foundations`")).toEqual([]);
    expect(bareFolderNames("See [01-foundations](../01-foundations/GUIDE.md).")).toEqual([]);
    expect(bareFolderNames("Run `python 02-hardware/scripts/device_status.py`.")).toEqual([]);
    expect(bareFolderNames("The scripts are in 02-hardware/scripts/.")).toEqual([]);
    expect(bareFolderNames("```bash\njupyter lab 01-foundations\n```")).toEqual([]);
  });

  // Where a guide writes a section's name into a link itself, it has to be
  // the name the site uses, or the prose and the sidebar disagree again.
  it.each(cases)("%s names a linked section as the sidebar does", (_name, { file, name }) => {
    const locale = name === "GUIDE.es.md" ? "es" : "en";
    const text = fs.readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
    const wrong: string[] = [];
    for (const [, label, href] of text.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      const section = linkedSection(href);
      if (!section) continue;
      const bare = label.replace(/`/g, "");
      // The folder name is replaced with the section's name at render.
      if (bare === section.dirName) continue;
      const expected = sectionName(section.slug, section.title, locale);
      // "Quantum Chemistry" for "Quantum Chemistry & Biochemistry" is fine:
      // the leading words of the name.
      if (!expected.toLowerCase().startsWith(bare.toLowerCase())) wrong.push(`[${label}] -> ${expected}`);
    }
    expect(wrong).toEqual([]);
  });
});
