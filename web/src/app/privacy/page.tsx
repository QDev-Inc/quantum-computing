import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import { PrivacyPageContent } from "@/components/privacy/privacy-page-content";

export const metadata: Metadata = {
  title: `Privacy — ${SITE_NAME}`,
  description: `What ${SITE_NAME} stores (your email and learning progress), where it lives, what it never collects, and how to delete all of it.`,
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
