import type { Metadata } from "next";
import { GLOSSARY } from "@/lib/glossary";
import { SITE_NAME } from "@/lib/site";
import { articleMetadata } from "@/lib/seo";
import { glossaryPage } from "@/components/glossary/glossary-index-page";

// The Spanish glossary, at /es/glossary. Same body as /glossary: the page
// renders both languages' entries at build and shows the Spanish set because
// the URL is under /es. Public and indexable, like its English twin.
export const metadata: Metadata = articleMetadata({
  title: `Glosario de computación cuántica — ${SITE_NAME}`,
  ogTitle: "Glosario de computación cuántica",
  description: `Una referencia de la A a la Z con ${GLOSSARY.length} términos de computación cuántica, de qubits y puertas a VQE y QAOA, cada uno enlazado a la lección que lo enseña.`,
  path: "/glossary",
  locale: "es",
});

export default function EsGlossaryPage() {
  return glossaryPage("es");
}
