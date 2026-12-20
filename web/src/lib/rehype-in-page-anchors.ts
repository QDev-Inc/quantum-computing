import type { Element, Root } from "hast";
import { slugify } from "./slug";

/**
 * The site's id for a heading that a guide links to in GitHub's form.
 *
 * Guides are read in two places, and the two give a heading different ids.
 * GitHub keeps accented letters and repeated hyphens: "## Cuestionario de
 * ubicación" is `#cuestionario-de-ubicación` there. The site's slugger
 * (slug.ts) keeps ASCII only and collapses hyphens, so the same heading is
 * `#cuestionario-de-ubicacin` here. A guide links with GitHub's form, which
 * works on GitHub, and this maps it to the id the site gave the heading.
 *
 * Only a fragment that cannot be a site id is mapped: one with a non-ASCII
 * character or a doubled hyphen. Every other fragment (an English heading,
 * a footnote's `user-content-fn-1`) is returned as written.
 */
export function siteAnchor(fragment: string): string {
  let decoded = fragment;
  try {
    decoded = decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
  return /[^\x00-\x7f]|--/.test(decoded) ? slugify(decoded) : fragment;
}

/**
 * Rewrites every in-page link (`href="#…"`) in a rendered guide through
 * siteAnchor, so a link written for GitHub lands on the same heading here.
 * The markdown step has already percent-encoded the fragment
 * (`#cuestionario-de-ubicaci%C3%B3n`); siteAnchor decodes it first.
 */
export function rehypeInPageAnchors() {
  return (tree: Root) => {
    const walk = (parent: Root | Element) => {
      for (const child of parent.children) {
        if (child.type !== "element") continue;
        const href = child.properties?.href;
        if (child.tagName === "a" && typeof href === "string" && href.startsWith("#")) {
          child.properties = { ...child.properties, href: `#${siteAnchor(href.slice(1))}` };
        }
        walk(child);
      }
    };
    walk(tree);
  };
}
