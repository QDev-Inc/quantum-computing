import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import { translate } from "@/i18n/translate";
import { AgentsPageContent } from "@/components/agents/agents-page-content";

export const metadata: Metadata = {
  title: `${translate("es", "agentsPage.metaTitle")} — ${SITE_NAME}`,
  description: translate("es", "agentsPage.metaDescription"),
  alternates: languageAlternates("/agents", "es"),
};

export default function AgentsPageEs() {
  return <AgentsPageContent locale="es" />;
}
