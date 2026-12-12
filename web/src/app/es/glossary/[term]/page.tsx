import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GLOSSARY, getTermBySlug, termSlug } from "@/lib/glossary";
import { GlossaryTermView, termMetadata } from "@/components/glossary/term-page-view";

interface PageProps {
  params: Promise<{ term: string }>;
}

export const dynamicParams = false;

// The same slugs as /glossary/[term]: a term's two pages differ only by /es.
export function generateStaticParams() {
  return GLOSSARY.map((t) => ({ term: termSlug(t.term) }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { term: slug } = await params;
  const term = getTermBySlug(slug);
  if (!term) return { title: "No encontrado" };
  return termMetadata(term, "es");
}

export default async function GlosarioTerminoPage({ params }: PageProps) {
  const { term: slug } = await params;
  const term = getTermBySlug(slug);
  if (!term) notFound();
  return <GlossaryTermView term={term} locale="es" />;
}
