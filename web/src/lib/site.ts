// Single source for the deployed site origin. Imported by the root layout
// (metadataBase), the sitemap, and robots so the base URL is defined once.
// learn.quantumdev.io is the canonical home: Quantum Learner is the Learn
// product of QDEV (quantumdev.io). The earlier origins (learner.quantumenv.dev,
// quantumlearner.dev, quantum.altivum.ai) are retired; see
// docs/learn-quantumdev-io-cutover.md.
export const SITE_URL = "https://learn.quantumdev.io";

// The one brand name (PR #170's rebrand, matching the nav). Consumed by the
// layout metadata (title, og:site_name, OG alt), the home route's titles, the
// footer, and every per-page "— Quantum Learner" title suffix, so the tab,
// social cards, and on-page chrome can never read three different names.
export const SITE_NAME = "Quantum Learner";

// The social-share card: the QDEV mark with this site's domain in mono beside
// it, as on quantumdev.io (source: scripts/og/share-card.html). Resolved to an
// absolute URL via metadataBase. Default for every route; pages that override
// openGraph must spread this back in (Next.js REPLACES a page-level openGraph
// object, it never deep-merges) so no route silently drops og:image's
// width/height/alt structure.
export const OG_IMAGE = {
  url: "/og.jpg",
  type: "image/jpeg",
  width: 1200,
  height: 630,
  alt: `${SITE_NAME}: the QDEV mark beside learn.quantumdev.io`,
};

/** Where a member writes for help, including about a payment. */
export const SUPPORT_EMAIL = "support@quantumdev.io";

/**
 * The subscription terms, once that page is published. While this is null
 * nothing links to terms; set it and every buy button links to them.
 */
export const TERMS_URL: string | null = null;
