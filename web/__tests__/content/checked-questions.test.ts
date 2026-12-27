/**
 * Every question in a guide is marked by the site: a ```quiz question or a
 * ```qcard with no `check` does not parse, so there is nowhere for "decide for
 * yourself whether you were right" to come back. These tests also hold the two
 * languages to one answer key, and the options to a shape that does not give
 * the answer away.
 *
 * One lesson at a time: npx jest checked-questions -t 02-hardware
 */
import { extractHeadings } from "@/lib/extract-headings";
import { parseCard } from "@/lib/card-schema";
import { parseQuiz } from "@/lib/quiz-schema";
import { mark, type AnswerCheck } from "@/lib/answer-check";
import { GUIDES } from "../_support/guides";

interface Question {
  id: string;
  prompt: string;
  hint?: string;
  answer: string;
  check: AnswerCheck;
  review?: string;
}

function questions(text: string): Question[] {
  const out: Question[] = [];
  for (const [, lang, body] of text.matchAll(/^```(quiz|qcard)\n([\s\S]*?)\n```/gm)) {
    if (lang === "qcard") {
      const { spec, error } = parseCard(body);
      if (!spec) throw new Error(`${body.slice(0, 80)}: ${error}`);
      out.push(spec);
    } else {
      const quiz = parseQuiz(body);
      if (quiz.error) throw new Error(`quiz ${body.slice(0, 120)}: ${quiz.error}`);
      out.push(...quiz.questions.map((q) => ({ ...q, id: `quiz:${q.id}`, prompt: q.q, answer: q.a })));
    }
  }
  return out;
}

const slugs = [...new Set(GUIDES.map((g) => g.slug))];
const guide = (slug: string, locale: string) => GUIDES.find((g) => g.slug === slug && g.locale === locale)!.text;

/** What must be the same in both languages: which options are right, and every number. */
const key = (c: AnswerCheck) =>
  c.type === "number"
    ? { type: c.type, answers: c.fields.map((f) => [f.answer, f.tolerance]), misses: c.misses.map((m) => m.values) }
    : { type: c.type, right: c.options.map((o) => o.correct) };

describe.each(slugs)("%s", (slug) => {
  it("has questions the site can mark, with one answer key in both languages", () => {
    const en = questions(guide(slug, "en"));
    const es = questions(guide(slug, "es"));
    expect(en.length).toBeGreaterThan(0);
    expect(es.map((q) => q.id)).toEqual(en.map((q) => q.id));
    expect(es.map((q) => key(q.check))).toEqual(en.map((q) => key(q.check)));
    expect(es.map((q) => Boolean(q.hint))).toEqual(en.map((q) => Boolean(q.hint)));
  });

  it.each(["en", "es"])("points every quiz question at a chapter that exists (%s)", (locale) => {
    const broken = questions(guide(slug, locale))
      .filter((q) => q.review !== undefined)
      .filter((q) => {
        const [lesson, heading] = q.review!.split("#");
        return !GUIDES.some((g) => g.slug === lesson && g.locale === locale && extractHeadings(g.text).some((h) => h.slug === heading));
      });
    expect(broken.map((q) => `${q.id} -> ${q.review}`)).toEqual([]);
  });

  it.each(["en", "es"])("does not accept a wrong number that has its own reason (%s)", (locale) => {
    for (const { id, check } of questions(guide(slug, locale))) {
      if (check.type !== "number") continue;
      for (const miss of check.misses) {
        expect([id, mark(check, { entries: miss.values.map(String) })]).toEqual([
          id,
          expect.objectContaining({ correct: false, whys: [miss.why] }),
        ]);
      }
    }
  });

  it.each(["en", "es"])("asks nobody to mark themselves (%s)", (locale) => {
    const prose = guide(slug, locale).replace(/^```[\s\S]*?^```/gm, "");
    expect(
      prose.match(/rate how well|before you reveal|show the\s+answer|after you reveal|Again \/ Hard|antes de (revelar|mostrar)|muestra la\s+respuesta|califica (qué|cómo)|Otra vez \//gi),
    ).toBeNull();
  });
});

describe("the right option", () => {
  const all = slugs.flatMap((slug) => ["en", "es"].map((locale) => ({ slug, locale })));
  it.each(["en", "es"])("is not usually the longest one (%s)", (locale) => {
    const picks = all
      .filter((g) => g.locale === locale)
      .flatMap((g) => questions(guide(g.slug, g.locale)))
      .flatMap(({ check }) => (check.type === "choice" ? [check.options] : []));
    const longest = picks.filter((options) => {
      const right = options.find((o) => o.correct)!.text.length;
      return options.every((o) => o.correct || o.text.length < right);
    });
    // Chance is about one in four. A reader who always picks the longest should not pass.
    expect(longest.length / picks.length).toBeLessThan(0.4);
  });
});
