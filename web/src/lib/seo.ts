import type { Metadata } from "next";
import { SITE_NAME, OG_IMAGE } from "./site";
import type { Locale } from "@/i18n/types";
import { hasSpanishTwin, localizePath } from "@/i18n/routes";

// Shared per-page SEO helpers. Relative URLs here resolve against
// metadataBase (SITE_URL) set in the root layout.

// Cut a description at a word boundary so meta/OG text never ends mid-word.
export function truncateAtWord(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
}

/** Open Graph's name for each language (Spanish targets Mexico, as localeCode does). */
export const OG_LOCALE: Record<Locale, string> = { en: "en_US", es: "es_MX" };

/**
 * `alternates` for a page that exists in both languages: its own canonical URL
 * and the hreflang set. Both pages of a pair must emit the same three
 * languages entries (each names itself and the other), or a search engine
 * ignores the pairing; x-default is the English page. `englishPath` is the
 * bare path ("/glossary"); the Spanish one is derived from it.
 */
export function languageAlternates(englishPath: string, locale: Locale) {
  const spanishPath = localizePath(englishPath, "es");
  return {
    canonical: locale === "es" ? spanishPath : englishPath,
    languages: { en: englishPath, es: spanishPath, "x-default": englishPath },
  };
}

// The full metadata shape for a content page: canonical URL + Open Graph
// article + Twitter summary card. Used by the glossary term pages and the
// lesson pages so both emit the same, complete set of tags.
export function articleMetadata(opts: {
  /** Full document title (with the site suffix). */
  title: string;
  /** Bare title for social cards. */
  ogTitle: string;
  description: string;
  /**
   * Site-relative ENGLISH path, e.g. "/learn/01-foundations". For a page with
   * a Spanish twin, pass the same English path from both pages and set
   * `locale` on the Spanish one: the canonical URL, og:url and the hreflang
   * pair are derived from it.
   */
  path: string;
  /** The language of this page. Defaults to English. */
  locale?: Locale;
}): Metadata {
  const { title, ogTitle, description, path: englishPath, locale = "en" } = opts;
  const paired = hasSpanishTwin(englishPath);
  const alternates = paired
    ? languageAlternates(englishPath, locale)
    : { canonical: englishPath };
  const path = alternates.canonical;
  return {
    title,
    description,
    alternates,
    // Next.js REPLACES a page-level openGraph object (no deep merge with the
    // root layout's), so the site name and branded card image must be spread
    // back in here or every article page silently drops them (see lib/site.ts).
    openGraph: {
      title: ogTitle,
      description,
      url: path,
      type: "article",
      siteName: SITE_NAME,
      images: [OG_IMAGE],
      ...(paired ? { locale: OG_LOCALE[locale] } : {}),
    },
    twitter: { card: "summary", title: ogTitle, description },
  };
}
