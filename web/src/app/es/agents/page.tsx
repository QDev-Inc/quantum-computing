import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import { agentT } from "@/lib/agent/agent-dict";
import { AgentsPageContent } from "@/components/agents/agents-page-content";

export const metadata: Metadata = {
  title: `${agentT("es", "agentsPage.metaTitle")} — ${SITE_NAME}`,
  description: agentT("es", "agentsPage.metaDescription"),
  alternates: languageAlternates("/agents", "es"),
};

export default function AgentsPageEs() {
  return <AgentsPageContent locale="es" />;
}
