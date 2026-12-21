import { robotsTxt, ROBOTS_ENTRIES } from "@/lib/agent/robots";
import { GET } from "@/app/robots.txt/route";
import { SITE_URL } from "@/lib/site";

describe("robots.txt", () => {
  const text = robotsTxt();
  const directives = text.split("\n").filter((l) => l && !l.startsWith("#"));

  it("allows every crawler and names the sitemap, with no Disallow", () => {
    // /e2e-fixtures/ and /lab/ are excluded by noindex; a Disallow would hide
    // the noindex from crawlers and cancel it.
    expect(directives).toEqual(["User-Agent: *", "Allow: /", `Sitemap: ${SITE_URL}/sitemap.xml`]);
  });

  it("names exactly the agent files in its comment block", () => {
    const named = text
      .split("\n")
      .filter((l) => l.startsWith("#   "))
      .map((l) => l.slice(4).split(/\s+/)[0]);
    expect(named).toEqual(ROBOTS_ENTRIES.map(([url]) => url));
    expect(named).toEqual([
      `${SITE_URL}/llms.txt`,
      `${SITE_URL}/site.json`,
      `${SITE_URL}/curriculum.json`,
      `${SITE_URL}/es/curriculum.json`,
      `${SITE_URL}/curriculum-answers.json`,
      `${SITE_URL}/schemas/curriculum.v1.schema.json`,
      `${SITE_URL}/schemas/curriculum-answers.v1.schema.json`,
      `${SITE_URL}/schemas/site.v1.schema.json`,
      `${SITE_URL}/schemas/progress-backup.v1.schema.json`,
      `${SITE_URL}/schemas/playground-share.v1.schema.json`,
    ]);
  });

  it("names no folder: /schemas/ has no index page, so each schema is named by its file", () => {
    expect(ROBOTS_ENTRIES.every(([url]) => !url.endsWith("/"))).toBe(true);
  });

  it("publishes no licence or content signal until the founder decides", () => {
    expect(text).not.toMatch(/^Content-Signal/im);
    expect(text).not.toMatch(/^License/im);
  });

  it("is served as plain text", async () => {
    const res = GET();
    expect(res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await res.text()).toBe(text);
  });
});
