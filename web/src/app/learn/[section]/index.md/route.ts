// The lesson as markdown, in English: out/learn/<slug>/index.md.
// Built from the same GUIDE the page renders (lib/agent/lesson-markdown.ts).
import { getSections } from "@/lib/sections";
import { lessonMarkdown } from "@/lib/agent/lesson-markdown";

export const dynamic = "force-static";

export function generateStaticParams() {
  return getSections().map((s) => ({ section: s.slug }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const md = await lessonMarkdown(section, "en");
  if (md === null) return new Response("Not found", { status: 404 });
  return new Response(md, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
