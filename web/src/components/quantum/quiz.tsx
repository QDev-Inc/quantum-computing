"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { cardShell, ErrorCard, EyebrowLabel, REVEAL_PANEL } from "./error-card";
import { secondaryActionClass } from "./answer-ui";
import { MarkedQuestion, RereadLink } from "./marked-question";
import { parseQuiz, quizCardId, type QuizQuestion } from "@/lib/quiz-schema";
import { fromQuiz, reviewHref } from "@/lib/marked-question";
import { clearKept } from "@/lib/kept-work";
import type { CardLocation } from "@/lib/review-store";
import { sectionShort } from "@/i18n/section-title";
import { useLocale } from "@/i18n";
import type { Locale } from "@/i18n/types";
import { TransitionLink } from "@/components/transition-link";

/**
 * A quiz rendered from a ```quiz fenced block in a GUIDE: marked questions
 * (marked-question.tsx), a running count, and a result once every question has
 * an answer. The data shape is in @/lib/quiz-schema, which the GUIDE-corpus
 * tests run over every fence.
 *
 * The count and the score use the FIRST answer to each question, so trying one
 * again after its answer was shown does not raise a score. "Start again" clears
 * the answers kept for this quiz and nothing else: the review schedule stays.
 *
 * A quiz with `placement` says where to start. At the pass mark or above it
 * links to the next lesson; either way it lists the chapters that teach what
 * was missed.
 *
 * IMPORTANT: never rename or reuse a question `id` — it is the localStorage
 * key, so a changed id silently orphans a learner's progress on that card.
 */

/** Where each question is taught, by question id, titled by the page that rendered the quiz. */
export type QuizReviews = Record<string, CardLocation>;

function QuizRow({
  item,
  n,
  titleId,
  lang,
  review,
  answerSeen,
  onAnswer,
}: {
  item: QuizQuestion;
  n: number;
  titleId: string;
  lang: Locale;
  review: CardLocation;
  answerSeen: boolean;
  onAnswer: (cardId: string, right: boolean) => void;
}) {
  const question = useMemo(() => fromQuiz(item), [item]);
  const { href, chapter } = review;
  const locate = useCallback((): CardLocation => ({ href, ...(chapter ? { chapter } : {}) }), [href, chapter]);
  return (
    <li className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:gap-4 sm:px-5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-chip bg-accent/10 font-mono text-sm font-medium tabular-nums text-accent-dark">
        {String(n).padStart(2, "0")}
      </span>
      <MarkedQuestion
        question={question}
        lang={lang}
        titleId={titleId}
        locate={locate}
        answerSeen={answerSeen}
        onAnswer={onAnswer}
      />
    </li>
  );
}

export function Quiz({
  source,
  locale,
  reviews,
}: {
  source: string;
  /** The language of the guide the quiz is in; the reader's language when not given. */
  locale?: Locale;
  reviews?: QuizReviews;
}) {
  const { t, locale: uiLocale } = useLocale();
  const quiz = useMemo(() => parseQuiz(source), [source]);
  // Whether the first answer to each question was right, by card id.
  const [answers, setAnswers] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  // Each press of "Start again" mounts the questions afresh. A question whose
  // answer was on screen before it counts as seen: a grade given then is assisted.
  const [run, setRun] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const listRef = useRef<HTMLOListElement>(null);
  const titleId = `${useId()}-title`;

  const onAnswer = useCallback((cardId: string, right: boolean) => {
    setAnswers((prev) => (prev.get(cardId) === right ? prev : new Map(prev).set(cardId, right)));
  }, []);

  // "Start again" leaves the page as it is pressed: focus goes to the first question.
  useEffect(() => {
    if (run > 0) listRef.current?.querySelector<HTMLElement>("fieldset button, fieldset input")?.focus();
  }, [run]);

  if (quiz.error) {
    return <ErrorCard label={t("quiz.parseError")} message={quiz.error} className="my-8" />;
  }

  const { questions, placement } = quiz;
  const total = questions.length;
  const answered = answers.size;
  const right = [...answers.values()].filter(Boolean).length;
  const done = answered === total;
  const locationOf = (q: QuizQuestion): CardLocation => reviews?.[q.id] ?? { href: reviewHref(q.review) };
  // Each chapter to read, once, in question order.
  const chapters = new Map<string, CardLocation>();
  for (const q of questions) {
    if (answers.get(quizCardId(q.id)) === false && !chapters.has(q.review)) chapters.set(q.review, locationOf(q));
  }
  const next = placement ? sectionShort(t, placement.next, placement.next) : "";
  const passed = placement !== undefined && right >= placement.pass;

  const startAgain = () => {
    for (const q of questions) clearKept("mark", quizCardId(q.id));
    setSeen((prev) => new Set([...prev, ...answers.keys()]));
    setAnswers(new Map());
    setRun((n) => n + 1);
  };

  return (
    // A group named by its heading; each question is a group named by the
    // heading and its own text, so its options are reached by name.
    <div role="group" aria-labelledby={titleId} data-quiz className={`not-prose my-8 overflow-hidden ${cardShell}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-(--bd) px-4 py-3 sm:px-5">
        <EyebrowLabel as="h3" id={titleId} strong>
          {t("quiz.eyebrow")}
        </EyebrowLabel>
        <span data-quiz-progress className="text-xs tabular-nums text-caption">
          {t("quiz.progress", { answered, total, right })}
        </span>
      </div>

      {placement && !done && (
        <p data-placement-rule className="border-b border-(--bd) px-4 py-3 text-sm text-(--text-body) sm:px-5">
          {t("quiz.placementRule", { pass: placement.pass, total, lesson: next })}
        </p>
      )}

      <ol ref={listRef} className="m-0 list-none divide-y divide-(--bd) p-0">
        {questions.map((item, i) => (
          <QuizRow
            key={`${item.id}:${run}`}
            item={item}
            n={i + 1}
            titleId={titleId}
            lang={locale ?? uiLocale}
            review={locationOf(item)}
            answerSeen={seen.has(quizCardId(item.id))}
            onAnswer={onAnswer}
          />
        ))}
      </ol>

      {/* Here from the start and empty until the last answer, so the result is announced. */}
      <div role="status" data-quiz-result={done ? (placement ? (passed ? "pass" : "read-first") : "score") : undefined}>
        {done && (
          <div className="border-t border-(--bd) px-4 py-4 sm:px-5">
            <div className={`rounded-control px-3.5 py-3 ${placement && !passed ? REVEAL_PANEL.warm : REVEAL_PANEL.accent}`}>
              <p className="text-base font-medium tabular-nums text-(--text-primary)">
                {t("quiz.score", { right, total })}
              </p>
              {placement && (
                <p className="mt-1 text-sm text-(--text-body)">
                  {passed
                    ? t("quiz.placementPass", { lesson: next })
                    : t("quiz.placementFail", { pass: placement.pass, total, lesson: next })}
                </p>
              )}
              {placement && passed && (
                <p className="mt-2 text-sm">
                  <TransitionLink href={`/learn/${placement.next}`} data-placement-next className="text-action focus-ring rounded-xs">
                    {t("quiz.placementStart", { lesson: next })}
                  </TransitionLink>
                </p>
              )}
              {chapters.size > 0 && (
                <>
                  <p className="mt-3 text-sm text-(--text-body)">
                    {t(placement && !passed ? "quiz.readFirst" : "quiz.readAgain")}
                  </p>
                  <ul data-quiz-chapters className="mt-1 list-none space-y-1 p-0 text-sm">
                    {[...chapters].map(([ref, to]) => (
                      <li key={ref}>
                        <RereadLink to={to} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        )}
      </div>
      {answered > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-(--bd) px-4 py-3 sm:px-5">
          <button type="button" onClick={startAgain} className={`min-h-11 ${secondaryActionClass}`}>
            {t("quiz.startAgain")}
          </button>
          <span className="text-xs text-caption">{t("quiz.startAgainNote")}</span>
        </div>
      )}
    </div>
  );
}
