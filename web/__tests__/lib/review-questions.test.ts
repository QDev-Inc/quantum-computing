/**
 * review-questions.json, the file /review reads for a card that kept no
 * question. It has to hold every marked question of the course in each
 * language, and every chapter link in it has to land on a heading.
 *
 * Beside it, the text form of the same questions: what a lesson shows before
 * its widgets load must hold the question and never the key.
 */
import { fenceMarkdown, fenceText } from "@/lib/agent/fence-text";
import { guideFences } from "@/lib/agent/guide-fences";
import { optionOrder, parseCheck } from "@/lib/answer-check";
import { parseCard } from "@/lib/card-schema";
import { getContent } from "@/lib/content";
import { extractHeadings } from "@/lib/extract-headings";
import { fenceCardIds } from "@/lib/lesson-checks";
import { fromCard, fromQuiz } from "@/lib/marked-question";
import { parseQuiz } from "@/lib/quiz-schema";
import { quizReviews, reviewQuestions } from "@/lib/review-chapters";
import { getSections } from "@/lib/sections";
import { cardSource, multi, number, quizQuestion } from "../_support/marked";

describe.each(["en", "es"] as const)("review-questions.json (%s)", (locale) => {
  const guides = async () =>
    Promise.all(
      getSections().map(async ({ slug }) => {
        const content = (await getContent(slug))!;
        return { slug, guide: locale === "es" ? content.markdownEs : content.markdown };
      }),
    );
  const fences = (guide: string) => guideFences(guide).filter((f) => f.lang === "quiz" || f.lang === "qcard");

  it("holds every quiz question and recall card, each with a check that parses", async () => {
    const { questions, lang } = await reviewQuestions(locale);
    expect(lang).toBe(locale);
    const ids = (await guides()).flatMap(({ guide }) => fences(guide).flatMap((f) => fenceCardIds(f.lang, f.body)));
    expect(ids.length).toBeGreaterThan(50);
    expect(Object.keys(questions).sort()).toEqual([...ids].sort());
    for (const [id, q] of Object.entries(questions)) {
      expect(() => parseCheck(q.check, id)).not.toThrow();
      expect(q.prompt.trim() && q.explanation.trim()).toBeTruthy();
    }
  });

  it("names a chapter that is in the lesson it links to", async () => {
    const titles = new Map((await guides()).map(({ slug, guide }) => [slug, extractHeadings(guide)]));
    const { questions } = await reviewQuestions(locale);
    for (const [id, q] of Object.entries(questions)) {
      const [, slug, hash] = /^\/learn\/([\w-]+)#(.+)$/.exec(q.href)!;
      const heading = titles.get(slug)!.find((h) => h.slug === decodeURIComponent(hash));
      expect([id, heading?.text]).toEqual([id, q.chapter]);
    }
  });

  it("gives each question of a lesson's quiz the same link as the lesson does", async () => {
    const { questions } = await reviewQuestions(locale);
    for (const { guide } of await guides()) {
      for (const f of fences(guide).filter((x) => x.lang === "quiz")) {
        for (const [id, where] of Object.entries(quizReviews(f.body, locale))) {
          expect(questions[`quiz:${id}`]).toMatchObject(where);
        }
      }
    }
  });

  it("keeps the key out of the text form of every question", async () => {
    for (const { guide } of await guides()) {
      for (const f of fences(guide)) {
        const form = fenceText(f.lang, f.body, locale);
        const text = JSON.stringify(form) + fenceMarkdown(form, "https://x.test/l", locale, "https://x.test/a");
        const questions =
          f.lang === "quiz" ? parseQuiz(f.body).questions.map(fromQuiz) : [fromCard(parseCard(f.body).spec!)];
        for (const q of questions) {
          const secret = [
            q.explanation,
            ...(q.check.type === "number"
              ? q.check.misses.map((m) => m.why)
              : q.check.options.flatMap((o) => (o.why ? [o.why] : []))),
          ];
          for (const s of secret) {
            expect(text).not.toContain(JSON.stringify(s).slice(1, -1));
            expect(text).not.toContain(s);
          }
        }
      }
    }
  });
});

describe("the text form of a marked question", () => {
  it("lists the options in the order the page shows them, and says how many to pick", () => {
    const one = fenceText("qcard", cardSource("c-1"), "en");
    const texts = ["Right one", "Wrong one", "Other wrong"];
    expect(one.options).toEqual(optionOrder("c-1", 3).map((i) => texts[i]));
    expect(one.facts).toHaveLength(1);
    const all = fenceText("qcard", cardSource("c-1", { check: multi }), "en");
    expect(all.facts).not.toEqual(one.facts);
  });

  it("names each number to give, without its value or its tolerance", () => {
    const text = fenceText("qcard", cardSource("c-1", { check: number }), "en");
    expect(text.fields).toEqual(["P(0)", "Shots"]);
    expect(JSON.stringify(text)).not.toMatch(/0\.5|0\.005|100/);
  });

  it.each([
    ["en", /7.*10/],
    ["es", /7.*10/],
  ] as const)("states the placement rule before the first answer (%s)", (locale, rule) => {
    const source = JSON.stringify({
      placement: { pass: 7, next: "01-foundations" },
      questions: Array.from({ length: 10 }, (_, i) => quizQuestion(`q-${i}`)),
    });
    expect(fenceText("quiz", source, locale).facts?.join(" ")).toMatch(rule);
  });
});
