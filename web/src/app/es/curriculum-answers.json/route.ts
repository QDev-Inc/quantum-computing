// curriculum-answers.json in Spanish: one reference answer per check, for after a
// learner's attempt (lib/agent/curriculum.ts). Schema: /schemas/curriculum-answers.v1.schema.json.
import { curriculumAnswers } from "@/lib/agent/curriculum";

export const dynamic = "force-static";

export async function GET() {
  return Response.json(await curriculumAnswers("es"));
}
