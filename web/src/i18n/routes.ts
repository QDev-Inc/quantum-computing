import type { Locale } from "./types";

/**
 * Spanish lives at its own URLs, under /es, for the pages a search engine can
 * read: the home page, the glossary and its term pages, pricing, privacy, the
 * changelog and the page for AI agents. Every other page (the lessons and the tools behind the
 * sign-up wall) has one URL and follows the learner's saved language.
 *
 * English keeps the bare path; there is no /en. The list of twins is decided
 * here and nowhere else: the auth wall, the sitemap, every link and the
 * language selector read it from this file, and routes.test.ts checks it
 * against the pages that exist under src/app/es.
 */
export const ES_PREFIX = "/es";

/** English paths that have a Spanish twin, exactly. */
const TWIN_PATHS = new Set(["/", "/pricing", "/privacy", "/changelog", "/glossary", "/agents"]);
/** English path prefixes whose every child has a Spanish twin. */
const TWIN_PREFIXES = ["/glossary"];

/** "/glossary/" and "/glossary" are the same page; "/" stays "/". */
function trimSlash(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

/** The language a URL fixes: "es" under /es, null where the URL does not say. */
export function pathLocale(pathname: string | null | undefined): Locale | null {
  if (!pathname) return null;
  const p = trimSlash(pathname);
  return p === ES_PREFIX || p.startsWith(`${ES_PREFIX}/`) ? "es" : null;
}

/** The English path of a URL: "/es/glossary" → "/glossary", "/es" → "/". */
export function stripLocale(pathname: string): string {
  const p = trimSlash(pathname);
  if (p === ES_PREFIX) return "/";
  if (p.startsWith(`${ES_PREFIX}/`)) return p.slice(ES_PREFIX.length);
  return p;
}

/** Whether an English path has a Spanish page under /es. */
export function hasSpanishTwin(englishPath: string): boolean {
  const p = trimSlash(englishPath);
  if (TWIN_PATHS.has(p)) return true;
  return TWIN_PREFIXES.some((prefix) => p.startsWith(`${prefix}/`));
}

/**
 * Point an internal link at the page in the given language. A path with a
 * Spanish twin gains or loses the /es prefix; any other path, and anything
 * that is not a site-relative path (a full URL, "#anchor", "mailto:"), comes
 * back unchanged. The query string and the fragment are kept.
 */
export function localizePath(href: string, locale: Locale): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const cut = href.search(/[?#]/);
  const path = cut === -1 ? href : href.slice(0, cut);
  const rest = cut === -1 ? "" : href.slice(cut);
  const english = stripLocale(path);
  if (!hasSpanishTwin(english)) return href;
  if (locale !== "es") return `${english}${rest}`;
  return `${ES_PREFIX}${english === "/" ? "" : english}${rest}`;
}

/** The English paths with a twin that are not generated from data. */
export const STATIC_TWIN_PATHS: readonly string[] = [...TWIN_PATHS];
