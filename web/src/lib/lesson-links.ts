import { getManifestSections } from "@/lib/manifest";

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
  const section = getManifestSections().find((s) => s.dirName === match[1]);
  return section ? `/learn/${section.slug}${match[2] ?? ""}` : href;
}

/** True for a link that still names a repository file after rewriting. */
export function isUnresolvedRepoLink(href: string): boolean {
  return !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(href);
}
