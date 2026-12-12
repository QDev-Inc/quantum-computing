import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GLOSSARY, getTermBySlug, termSlug } from "@/lib/glossary";
import { GlossaryTermView, termMetadata } from "@/components/glossary/term-page-view";

interface PageProps {
  params: Promise<{ term: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return GLOSSARY.map((t) => ({ term: termSlug(t.term) }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { term: slug } = await params;
  const term = getTermBySlug(slug);
  if (!term) return { title: "Not Found" };
  return termMetadata(term, "en");
}

// The Spanish page of each term is /es/glossary/[term]; both render
// GlossaryTermView, which holds the markup and the schema.org data.
export default async function GlossaryTermPage({ params }: PageProps) {
  const { term: slug } = await params;
  const term = getTermBySlug(slug);
  if (!term) notFound();
  return <GlossaryTermView term={term} locale="en" />;
}
