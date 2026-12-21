// The lesson as markdown, in Spanish: out/es/learn/<slug>/index.md.
// The lesson page itself has one URL in both languages (routes.ts); this copy
// is the Spanish text for a reader that fetches rather than browses.
import { getSections } from "@/lib/sections";
import { lessonMarkdown } from "@/lib/agent/lesson-markdown";

export const dynamic = "force-static";

export function generateStaticParams() {
  return getSections().map((s) => ({ section: s.slug }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const md = await lessonMarkdown(section, "es");
  if (md === null) return new Response("Not found", { status: 404 });
  return new Response(md, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
