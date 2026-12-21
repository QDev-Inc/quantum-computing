import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import { PrivacyPageContent } from "@/components/privacy/privacy-page-content";

export const metadata: Metadata = {
  title: `Privacy — ${SITE_NAME}`,
  description: `Without an account, your progress lives only in your browser: nothing identifies you, and nothing leaves your device but the requests that fetch the site. What ${SITE_NAME} stores if you create one, what it never collects, and how to delete it.`,
  alternates: languageAlternates("/privacy", "en"),
};

/**
 * A plain-English, verifiable privacy page. Body copy is localized in
 * PrivacyPageContent; the Spanish page, with Spanish metadata, is
 * app/es/privacy/page.tsx.
 */
export default function PrivacyPage() {
  return <PrivacyPageContent />;
}
