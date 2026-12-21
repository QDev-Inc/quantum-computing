import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import { translate } from "@/i18n/translate";
import { AgentsPageContent } from "@/components/agents/agents-page-content";

export const metadata: Metadata = {
  title: `${translate("en", "agentsPage.metaTitle")} — ${SITE_NAME}`,
  description: translate("en", "agentsPage.metaDescription"),
  alternates: languageAlternates("/agents", "en"),
};

/** What the site publishes for AI assistants, and how to use the course with one. Spanish: app/es/agents. */
export default function AgentsPage() {
  return <AgentsPageContent locale="en" />;
}
