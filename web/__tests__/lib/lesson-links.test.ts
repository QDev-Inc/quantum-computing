import fs from "fs";
import path from "path";
import { isUnresolvedRepoLink, lessonHref } from "@/lib/lesson-links";
import { getManifestSections } from "@/lib/manifest";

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

  it("finds the guides", () => {
    expect(guides.length).toBeGreaterThanOrEqual(getManifestSections().length);
  });

  it.each(guides.map((g) => [path.relative(REPO_ROOT, g), g]))("%s", (_name, file) => {
    const text = fs.readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
    const hrefs = [...text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => m[1]);
    const dead = hrefs.filter((h) => isUnresolvedRepoLink(lessonHref(h)!));
    expect(dead).toEqual([]);
  });
});
