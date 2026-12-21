// web/src/app/glossary/page.tsx
import type { Metadata } from "next";
import { glossaryPage } from "@/components/glossary/glossary-index-page";
import { SITE_NAME } from "@/lib/site";
import { articleMetadata } from "@/lib/seo";

// Public and indexable (see auth-wall.tsx): no robots override here.
export const metadata: Metadata = articleMetadata({
  title: `Quantum computing glossary — ${SITE_NAME}`,
  ogTitle: "Quantum computing glossary",
  description:
    "An A-Z reference of 100 quantum computing terms, from qubits and gates to VQE and QAOA, each linked to the lesson that teaches it.",
  path: "/glossary",
});

export default function GlossaryPage() {
  return glossaryPage("en");
}
