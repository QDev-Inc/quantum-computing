import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { SITE_URL } from "@/lib/site";
import { GLOSSARY, termSlug } from "@/lib/glossary";
import { isPublicPath } from "@/components/auth/auth-wall";

describe("sitemap", () => {
  it("lists only the public routes, all absolute", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls.slice(0, 7)).toEqual([
      `${SITE_URL}`,
      `${SITE_URL}/pricing`,
      `${SITE_URL}/privacy`,
      `${SITE_URL}/founding-ten`,
      `${SITE_URL}/changelog`,
      `${SITE_URL}/glossary`,
      `${SITE_URL}/founding-ten/charter-01`,
    ]);
    expect(urls.every((u) => u.startsWith("https://"))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("lists every glossary term, derived from the glossary", () => {
    const urls = sitemap().map((e) => e.url);
    for (const term of GLOSSARY) {
      expect(urls).toContain(`${SITE_URL}/glossary/${termSlug(term.term)}`);
    }
    expect(urls.filter((u) => u.includes("/glossary/"))).toHaveLength(GLOSSARY.length);
  });

  it("lists nothing the sign-up wall would turn away", () => {
    // The wall and the sitemap must agree: a walled URL in the sitemap sends
    // crawlers into a redirect to /login.
    for (const url of sitemap().map((e) => e.url)) {
      expect(isPublicPath(url.slice(SITE_URL.length) || "/")).toBe(true);
    }
  });

  it("advertises the changelog — it is public, and it is the freshness signal", () => {
    expect(sitemap().map((e) => e.url)).toContain(`${SITE_URL}/changelog`);
  });

  it("excludes every route behind the sign-up wall", () => {
    const urls = sitemap().map((e) => e.url);
    for (const walled of [
      "/playground",
      "/review",
      "/runbook",
      "/credentials",
      "/workspace",
      "/learn/",
    ]) {
      expect(urls.some((u) => u.includes(walled))).toBe(false);
    }
  });
});

describe("robots", () => {
  it("allows all crawlers (no disallow — noindex needs crawlability) and points to the sitemap", () => {
    const r = robots();
    // /e2e-fixtures/ pages are excluded via rendered noindex meta + sitemap
    // absence. A robots.txt Disallow would CANCEL the noindex (crawlers never
    // fetch the page, never see the meta, and can still index the bare URL),
    // so this pin also guards against someone "helpfully" re-adding one.
    expect(r.rules).toEqual({ userAgent: "*", allow: "/" });
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });

  it("keeps the e2e fixtures out of the sitemap", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls.some((u) => u.includes("e2e-fixtures"))).toBe(false);
  });
});
