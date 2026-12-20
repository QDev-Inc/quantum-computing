// The committed map of every check (review card) in the curriculum to the
// lesson and the chapter headings it sits under.
//
// web/src/lib/check-map.json is written by `npm run gen:check-map` from every
// GUIDE.md, and __tests__/content/check-map.test.ts fails when it no longer
// matches a guide in either language. Regenerate it after adding, moving or
// removing a qcard, a quiz question or a graded fence.
//
// A section holds three lists of one length: `ids` (review card ids, in
// reading order), and for each card the `##` and `###` ordinals it sits under
// (`h2`, `h3`; see GuideCheck in lesson-checks.ts). The sidebar and /workspace
// count a section's checks from it; a chapter's own list comes from the
// renderer (rehypeChapters). The ids are one to a line, apart from the
// numbers, so a card id is never read as a figure by the repo's text guards.

import map from "./check-map.json";

interface SectionChecks {
  ids: string[];
  h2: number[];
  h3: number[];
}
const SECTIONS = map.sections as Record<string, SectionChecks>;

/** The card ids of a section's checks, in reading order. Empty for an unknown section. */
export function sectionCheckIds(slug: string): string[] {
  return Object.hasOwn(SECTIONS, slug) ? [...SECTIONS[slug].ids] : [];
}

let sectionByCard: Map<string, string> | null = null;

/** The section a card belongs to, or "" for a card no guide carries (a retired id). */
export function sectionOfCard(cardId: string): string {
  if (!sectionByCard) {
    sectionByCard = new Map();
    for (const [slug, section] of Object.entries(SECTIONS)) {
      for (const id of section.ids) sectionByCard.set(id, slug);
    }
  }
  return sectionByCard.get(cardId) ?? "";
}
