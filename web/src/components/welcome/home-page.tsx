import { getSections } from "@/lib/sections";
import { getContentSummary } from "@/lib/content";
import { homeJsonLd, jsonLdScript } from "@/lib/agent/json-ld";
import { translate } from "@/i18n/translate";
import { sectionTitle } from "@/i18n/section-title";
import type { Locale } from "@/i18n/types";
import { HomePageContent } from "./home-page-content";

/**
 * Server shell of / and /es: load curriculum numbers once at build time, then
 * hand them to the client HomePageContent so the language selector can
 * re-render all copy. The schema.org markup is written in the URL's language.
 */
export async function homePage(locale: Locale) {
  const sections = getSections();
  const summaries = (
    await Promise.all(sections.map((s) => getContentSummary(s.slug)))
  ).map((s) => s ?? "");
  const notebookTotal = sections.reduce((n, s) => n + s.notebookCount, 0);
  const t = (key: string) => translate(locale, key);
  const lessons = sections.map((s) => ({ slug: s.slug, title: sectionTitle(t, s.slug, s.title) }));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd(locale, lessons)) }} />
      <HomePageContent
        sections={sections}
        summaries={summaries}
        notebookTotal={notebookTotal}
      />
    </>
  );
}
