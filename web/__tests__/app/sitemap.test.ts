import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { SITE_URL } from "@/lib/site";
import { GLOSSARY, termSlug } from "@/lib/glossary";
import { isPublicPath } from "@/components/auth/auth-wall";
import { STATIC_TWIN_PATHS } from "@/i18n";

describe("sitemap", () => {
  it("lists only the public routes, all absolute", () => {
    const urls = sitemap().map((e) => e.url);
    // A page with a Spanish twin is followed by that twin; /founding-ten has none.
    expect(urls.slice(0, 12)).toEqual([
      `${SITE_URL}`,
      `${SITE_URL}/es`,
      `${SITE_URL}/pricing`,
      `${SITE_URL}/es/pricing`,
      `${SITE_URL}/privacy`,
      `${SITE_URL}/es/privacy`,
      `${SITE_URL}/founding-ten`,
      `${SITE_URL}/changelog`,
      `${SITE_URL}/es/changelog`,
      `${SITE_URL}/glossary`,
      `${SITE_URL}/es/glossary`,
      `${SITE_URL}/founding-ten/charter-01`,
    ]);
    expect(urls.every((u) => u.startsWith("https://"))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("lists every glossary term, derived from the glossary", () => {
    const urls = sitemap().map((e) => e.url);
    for (const term of GLOSSARY) {
      expect(urls).toContain(`${SITE_URL}/glossary/${termSlug(term.term)}`);
      expect(urls).toContain(`${SITE_URL}/es/glossary/${termSlug(term.term)}`);
    }
    // Once in English and once in Spanish, and nothing else.
    expect(urls.filter((u) => u.includes("/glossary/"))).toHaveLength(GLOSSARY.length * 2);
  });

  it("pairs every page that exists in both languages, in both directions", () => {
    const entries = sitemap();
    const byUrl = new Map(entries.map((e) => [e.url, e]));
    const spanish = entries.filter((e) => e.url.startsWith(`${SITE_URL}/es`));
    // Every static twin and every term has a Spanish entry.
    expect(spanish).toHaveLength(STATIC_TWIN_PATHS.length + GLOSSARY.length);
    for (const es of spanish) {
      const languages = es.alternates?.languages as Record<string, string>;
      // The Spanish entry names itself and an English page that is listed too…
      expect(languages.es).toBe(es.url);
      const en = byUrl.get(languages.en);
      expect(en).toBeDefined();
      // …and that English entry carries the identical pair. A one-way hreflang
      // is ignored by search engines.
      expect(en!.alternates?.languages).toEqual(languages);
    }
    // A page with no twin claims no other language.
    expect(byUrl.get(`${SITE_URL}/founding-ten`)!.alternates).toBeUndefined();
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
