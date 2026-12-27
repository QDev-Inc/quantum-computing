/**
 * Every card of the course, answered, must fit in one synced snapshot: the
 * sync function refuses a larger one whole, and the learner would stop syncing
 * for good. The rest of the cap is for the practice log and saved circuits.
 */
import { readFileSync } from "fs";
import path from "path";
import { fromCard, fromQuiz, recallSource } from "@/lib/marked-question";
import { parseCard } from "@/lib/card-schema";
import { parseQuiz } from "@/lib/quiz-schema";
import { GUIDES, REPO_ROOT } from "../_support/guides";
import { isCheckFence } from "@/lib/lesson-checks";
import { guideFences } from "@/lib/agent/guide-fences";

const CAP = Number(
  readFileSync(path.join(REPO_ROOT, "lambda/sync/index.mjs"), "utf8").match(/MAX_SNAPSHOT_BYTES = ([\d_]+)/)![1].replace(/_/g, ""),
);
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
/** A schedule record, a location and the keys, generously. */
const OVERHEAD = 500;

it.each(["en", "es"] as const)("the whole course fits under the sync cap with room to spare (%s)", (locale) => {
  let total = 0;
  let cards = 0;
  for (const guide of GUIDES.filter((g) => g.locale === locale)) {
    for (const { lang, body } of guideFences(guide.text)) {
      if (!isCheckFence(lang)) continue;
      const questions =
        lang === "quiz" ? parseQuiz(body).questions.map(fromQuiz) : lang === "qcard" ? [fromCard(parseCard(body).spec!)] : null;
      const sizes = questions
        ? // Stored as a JSON string inside a JSON string, so its quotes are escaped twice.
          questions.map((q) => bytes(JSON.stringify({ prompt: q.prompt, answer: q.explanation, source: recallSource(q, locale) })))
        : [bytes(JSON.stringify({ source: body }))];
      for (const size of sizes) {
        total += size + OVERHEAD;
        cards += 1;
      }
    }
  }
  expect(cards).toBeGreaterThan(150);
  expect(total).toBeLessThan(CAP - 40_000);
});
