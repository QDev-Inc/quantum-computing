import { llmsTxt, TOOL_PATHS } from "@/lib/agent/llms";
import { GET } from "@/app/llms.txt/route";
import pages from "@/lib/agent/pages.json";
import { getSections } from "@/lib/sections";
import { SITE_URL } from "@/lib/site";
import {
  AGENTS_PAGE_PATH,
  LLMS_TXT_PATH,
  SCHEMA_FILES,
  SITE_JSON_PATH,
  SITEMAP_PATH,
  answersPath,
  curriculumPath,
  lessonMarkdownPath,
  repoUrl,
  schemaPath,
  wheelPath,
  type SchemaName,
} from "@/lib/agent/urls";
import { claimHits, r3Hits } from "../_support/agent-copy";

const SWITCHES = [
  "NEXT_PUBLIC_TUTOR_URL",
  "NEXT_PUBLIC_SYNC_URL",
  "NEXT_PUBLIC_BILLING_URL",
  "NEXT_PUBLIC_QPU_URL",
  "NEXT_PUBLIC_REVIEW_PREFS_URL",
  "NEXT_PUBLIC_COGNITO_USER_POOL_ID",
  "NEXT_PUBLIC_COGNITO_CLIENT_ID",
  "NEXT_PUBLIC_COGNITO_DOMAIN",
];
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of SWITCHES) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of SWITCHES) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

/** Every path the site publishes for agents, from the code that writes them. */
function knownPaths(): Set<string> {
  const paths = new Set<string>([LLMS_TXT_PATH, SITE_JSON_PATH, SITEMAP_PATH, AGENTS_PAGE_PATH, wheelPath(), ...TOOL_PATHS]);
  for (const l of ["en", "es"] as const) {
    paths.add(curriculumPath(l));
    paths.add(answersPath(l));
    for (const s of getSections()) paths.add(lessonMarkdownPath(s.slug, l));
  }
  for (const name of Object.keys(SCHEMA_FILES) as SchemaName[]) paths.add(schemaPath(name));
  for (const p of pages.pages) if (!p.path.includes("*")) paths.add(p.path);
  return paths;
}

const urls = (text: string) => [...text.matchAll(/https?:\/\/[^\s)`>]+/g)].map((m) => m[0].replace(/[.,]$/, ""));

describe("llms.txt", () => {
  it("follows the llmstxt shape: a title, a quote, then sections", () => {
    const lines = llmsTxt().split("\n");
    expect(lines[0]).toBe("# Quantum Learner");
    expect(lines[2].startsWith("> ")).toBe(true);
    const headings = lines.filter((l) => l.startsWith("## "));
    expect(headings).toEqual([
      "## Lessons",
      "## Data",
      "## Run it yourself",
      "## Teaching with this course",
      "## Browser-only tools",
      "## Not available on this site",
      "## Source",
    ]);
  });

  it("lists every lesson in both languages", () => {
    const text = llmsTxt();
    for (const s of getSections()) {
      expect(text).toContain(`${SITE_URL}${lessonMarkdownPath(s.slug, "en")}`);
      expect(text).toContain(`${SITE_URL}${lessonMarkdownPath(s.slug, "es")}`);
    }
  });

  it("names only files the site publishes, or the repository", () => {
    const known = knownPaths();
    for (const url of urls(llmsTxt())) {
      if (url.startsWith(repoUrl())) continue;
      expect(url.startsWith(SITE_URL)).toBe(true);
      const path = url.slice(SITE_URL.length).replace(/[#].*$/, "") || "/";
      expect([url, known.has(path)]).toEqual([url, true]);
    }
  });

  it("advertises nothing that is off, outside the list that says so", () => {
    const text = llmsTxt();
    const [before, after] = text.split("## Not available on this site");
    const rest = after.slice(after.indexOf("## Source"));
    expect(claimHits(before + rest, "llms.txt")).toEqual([]);
    expect(r3Hits(text, "llms.txt")).toEqual([]);
  });

  it("lists every backend that is off as a negation", () => {
    const section = llmsTxt().split("## Not available on this site\n\n")[1].split("\n\n")[0].split("\n");
    expect(section).toHaveLength(6);
    for (const line of section) expect(line).toMatch(/\b(not|no|nothing)\b/i);
  });

  it("drops the tutor line when the tutor is on, and adds nothing", () => {
    const off = llmsTxt();
    process.env.NEXT_PUBLIC_TUTOR_URL = "https://tutor.example";
    const on = llmsTxt();
    const removed = off.split("\n").filter((l) => !on.split("\n").includes(l));
    const added = on.split("\n").filter((l) => !off.split("\n").includes(l));
    expect(removed).toEqual(["- The lesson tutor does not answer questions."]);
    expect(added).toEqual([]);
  });

  it("is served as plain text", async () => {
    const res = GET();
    expect(res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await res.text()).toBe(llmsTxt());
  });
});
