// curriculum.json in Spanish: every lesson, chapter, notebook, glossary term and
// check, as questions only (lib/agent/curriculum.ts). Schema: /schemas/curriculum.v1.schema.json.
import { curriculum } from "@/lib/agent/curriculum";
import { renderChapters } from "@/lib/agent/chapters";

export const dynamic = "force-static";

export async function GET() {
  return Response.json(await curriculum("es", renderChapters));
}
