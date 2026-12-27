// review-questions.json in Spanish: the marked questions by review-card id, for /review to
// ask a card that kept no question of its own (lib/review-chapters.ts).
import { reviewQuestions } from "@/lib/review-chapters";

export const dynamic = "force-static";

export async function GET() {
  return Response.json(await reviewQuestions("es"));
}
