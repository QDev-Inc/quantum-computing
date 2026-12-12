import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { allBadges, badgeSlug } from "@/lib/founding-ten";
import { GLOSSARY, termSlug } from "@/lib/glossary";
import { hasSpanishTwin, localizePath } from "@/i18n/routes";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  // Only public routes belong here, and "public" is decided in one place:
  // components/auth/auth-wall.tsx. The lessons, playground, review, runbook,
  // credentials and workspace sit behind the sign-up wall, carry a noindex
  // meta and redirect signed-out visitors to /login. Advertising them would
  // only send crawlers into that redirect.
  //
  // /glossary and its term pages are public and indexable (founder,
  // 2026-12-10). Term URLs are derived from the glossary itself, so a new
  // term is picked up for free.
  //
  // /founding-ten and its issued-badge proof pages are public too: a
  // credential nobody can find is not proof of anything. Badge URLs are
  // derived from the registry, so an open slot never gets an entry.
  //
  // /changelog is public as the freshness signal a prospective learner checks.
  //
  // A page that exists in both languages (i18n/routes.ts) is listed twice, once
  // per URL, and both entries carry the same hreflang set, which is how a
  // sitemap tells a search engine the two are one page in two languages.
  const staticPaths = ["", "/pricing", "/privacy", "/founding-ten", "/changelog", "/glossary"];
  const badgePaths = allBadges().map((b) => `/founding-ten/${badgeSlug(b)}`);
  const termPaths = GLOSSARY.map((t) => `/glossary/${termSlug(t.term)}`);
  const abs = (p: string) => `${SITE_URL}${p === "/" ? "" : p}`;
  return [...staticPaths, ...badgePaths, ...termPaths].flatMap((p) => {
    const english = p === "" ? "/" : p;
    if (!hasSpanishTwin(english)) return [{ url: abs(english) }];
    const spanish = localizePath(english, "es");
    const alternates = { languages: { en: abs(english), es: abs(spanish) } };
    return [
      { url: abs(english), alternates },
      { url: abs(spanish), alternates },
    ];
  });
}
