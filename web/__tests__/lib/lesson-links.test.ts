import fs from "fs";
import path from "path";
import { isUnresolvedRepoLink, lessonHref } from "@/lib/lesson-links";
import { extractHeadings } from "@/lib/extract-headings";
import { siteAnchor } from "@/lib/rehype-in-page-anchors";
import { getManifestSections, notebookPathFilename, notebookTitle } from "@/lib/manifest";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("lessonHref", () => {
  it("sends a guide's link to another guide's file to that lesson's page", () => {
    expect(lessonHref("../00-prereqs/GUIDE.md")).toBe("/learn/00-prereqs");
    expect(lessonHref("../01-foundations/GUIDE.md#bell-states")).toBe("/learn/01-foundations#bell-states");
    expect(lessonHref("../00-linear-algebra/GUIDE.es.md")).toBe("/learn/00-linear-algebra");
    expect(lessonHref("01-foundations/GUIDE.md")).toBe("/learn/01-foundations");
  });

  it("leaves every other link alone", () => {
    for (const href of ["https://arxiv.org/abs/1411.4028", "#summary", "/glossary/qubit", "mailto:info@quantumdev.io"]) {
      expect(lessonHref(href)).toBe(href);
    }
    expect(lessonHref(undefined)).toBeUndefined();
    // Not a section: left as written, for the content check below to catch.
    expect(lessonHref("../not-a-section/GUIDE.md")).toBe("../not-a-section/GUIDE.md");
  });
});

describe("every link in every lesson guide resolves on the site", () => {
  // The bug this pins: the on-ramp lessons linked onward with
  // `../00-prereqs/GUIDE.md`, which reads on GitHub and was a 404 here.
  const guides = getManifestSections().flatMap((s) =>
    ["GUIDE.md", "GUIDE.es.md"]
      .map((name) => path.join(REPO_ROOT, s.dirName, name))
      .filter((file) => fs.existsSync(file)),
  );
  // A link to one of the section's own notebooks (`notebooks/01-x.ipynb`) is
  // pointed at the notebook by rehype-notebook-links, so it resolves too, but
  // only for a notebook the section really ships.
  const shipsNotebook = (file: string, href: string) => {
    const dirName = path.basename(path.dirname(file));
    const filename = notebookPathFilename(href, dirName);
    return filename !== null && notebookTitle(dirName, filename) !== undefined;
  };

  it("finds the guides", () => {
    expect(guides.length).toBeGreaterThanOrEqual(getManifestSections().length);
  });

  it.each(guides.map((g) => [path.relative(REPO_ROOT, g), g]))("%s", (_name, file) => {
    const text = fs.readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
    const hrefs = [...text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => m[1]);
    const dead = hrefs.filter((h) => isUnresolvedRepoLink(lessonHref(h)!) && !shipsNotebook(file, h));
    expect(dead).toEqual([]);
  });
});

describe("every in-page link in every lesson guide lands on a heading", () => {
  // An in-page link (`#placement-quiz`) opens the chapter that holds its
  // target (lesson-chapters.tsx). Guides are read on the site and on GitHub,
  // and the two give an accented heading different ids: GitHub keeps the
  // letter ("#cuestionario-de-ubicación"), the site's slugger drops it
  // ("#cuestionario-de-ubicacin"). A guide writes GitHub's form and
  // rehype-in-page-anchors maps it to the site's, so each link must land in
  // BOTH places.
  const guides = getManifestSections().flatMap((s) =>
    ["GUIDE.md", "GUIDE.es.md"]
      .map((name) => path.join(REPO_ROOT, s.dirName, name))
      .filter((file) => fs.existsSync(file)),
  );

  // GitHub's heading id (github-slugger): lower case, drop everything but
  // letters, marks, numbers, connector punctuation, hyphens and spaces, then
  // each space becomes a hyphen. Hyphens are not collapsed.
  const githubSlug = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
      .replace(/ /g, "-");

  it.each(guides.map((g) => [path.relative(REPO_ROOT, g), g]))("%s", (_name, file) => {
    const source = fs.readFileSync(file, "utf8");
    const headings = extractHeadings(source);
    const siteIds = new Set(headings.map((h) => h.slug));
    const githubIds = new Set(headings.map((h) => githubSlug(h.text)));
    const text = source.replace(/```[\s\S]*?```/g, "");
    const anchors = [...text.matchAll(/\]\(#([^)\s]+)\)/g)].map((m) => m[1]);
    expect(anchors.filter((a) => !siteIds.has(siteAnchor(a)))).toEqual([]);
    expect(anchors.filter((a) => !githubIds.has(a))).toEqual([]);
  });

  it("links the prerequisites' placement quiz from its introduction", () => {
    const en = fs.readFileSync(path.join(REPO_ROOT, "00-prereqs/GUIDE.md"), "utf8");
    const es = fs.readFileSync(path.join(REPO_ROOT, "00-prereqs/GUIDE.es.md"), "utf8");
    expect(en).toMatch(/\[placement quiz\]\(#placement-quiz\) at the\s+end of this lesson/);
    expect(es).toMatch(/\[cuestionario de ubicación\]\(#cuestionario-de-ubicación\) al final de esta lección/);
  });
});
