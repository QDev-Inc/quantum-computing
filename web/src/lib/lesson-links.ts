import { getManifestSections } from "@/lib/manifest";
import { translate } from "@/i18n/translate";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/types";

/**
 * Lesson guides are written to read on GitHub as well as here, so one guide
 * points at another by its file: `../00-prereqs/GUIDE.md`. That path means
 * nothing on the site (it was a 404 for every "move on to the next section"
 * link), so the renderer sends it to the lesson's page instead.
 *
 * Only a link to a known section's guide is rewritten. Anything else comes
 * back unchanged, and a build-time test fails on a relative guide link this
 * cannot resolve.
 */
const GUIDE_LINK = /^(?:\.\.?\/)*([A-Za-z0-9-]+)\/GUIDE(?:\.es)?\.md(#.*)?$/;

export function lessonHref(href: string | undefined): string | undefined {
  if (!href) return href;
  const match = GUIDE_LINK.exec(href);
  if (!match) return href;
  const section = sectionByDir(match[1]);
  return section ? `/learn/${section.slug}${match[2] ?? ""}` : href;
}

function sectionByDir(dirName: string) {
  return getManifestSections().find((s) => s.dirName === dirName);
}

/** The section whose guide a link points at, or undefined for any other link. */
export function linkedSection(href: string | undefined) {
  const match = href ? GUIDE_LINK.exec(href) : null;
  return match ? sectionByDir(match[1]) : undefined;
}

/** The section a bare folder name (`01-foundations`) names, if it is one. */
export function sectionForDirName(text: string) {
  return sectionByDir(text.trim());
}

/**
 * A section's name as prose refers to it: its localised title up to the
 * colon. "Prerequisites: From Zero to Ready-for-Quantum" is "Prerequisites";
 * a title with no subtitle is the name as it stands. These are the leading
 * words of the row the sidebar shows, so a reader who follows a reference
 * finds the same words there.
 *
 * Guides used to refer to each other by folder number ("module 05",
 * `01-foundations`). The sidebar numbers sections by position, so with two
 * on-ramps ahead of Foundations every one of those numbers named a different
 * row: "module 05" was Chemistry in the prose and Quantum ML in the sidebar.
 */
export function sectionName(slug: string, fallbackTitle: string, locale: Locale = DEFAULT_LOCALE): string {
  const key = `sections.${slug}.title`;
  const title = translate(locale, key);
  return (title === key ? fallbackTitle : title).split(":")[0].trim();
}

/** True for a link that still names a repository file after rewriting. */
export function isUnresolvedRepoLink(href: string): boolean {
  return !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(href);
}
