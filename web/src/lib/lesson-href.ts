// Its own module, with no imports: both the review store and the cross-device
// merge check a stored lesson address, and the merge must not pull the store in.

/**
 * A stored href is an unchecked value out of localStorage (and the sync
 * backend), and /review turns it into a link. Only a path that is under
 * /learn/ on this site, and still is once a browser has resolved it, passes:
 * no scheme, no host, no backslash, no control character or space, and no
 * "." or ".." segment (a browser folds those, so "/learn/x/../../pricing"
 * would leave the lessons). Percent-encoded dots are folded the same way, so
 * they are refused too.
 */
export function lessonHref(href: unknown): string | null {
  if (typeof href !== "string" || href.length > 512) return null;
  if (/[\u0000-\u0020\u007f\\]/.test(href)) return null;
  if (!/^\/learn\/[^/]/.test(href)) return null;
  const path = href.split(/[?#]/, 1)[0];
  for (const segment of path.split("/")) {
    const plain = segment.replace(/%2e/gi, ".");
    if (plain === "." || plain === "..") return null;
  }
  return href;
}
