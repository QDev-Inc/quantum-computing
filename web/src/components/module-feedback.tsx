"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLocale } from "@/i18n";
import type { FormQuestions } from "@/lib/feedback/questions";
import { MAX_COMMENT_CHARS, sendFeedback } from "@/lib/feedback/client";
import { isFeedbackConfigured } from "@/lib/live-features";

/**
 * The feedback form at the foot of a lesson: the module's own questions
 * (lib/feedback/questions.ts), one pick each, and a box for anything else.
 *
 * Everything is optional and nothing is stored in the browser. Hidden until
 * NEXT_PUBLIC_FEEDBACK_URL is set, so a build with no endpoint never shows a
 * form that goes nowhere.
 */
export function ModuleFeedback({ slug, questions }: { slug: string; questions: FormQuestions | null }) {
  if (!questions || !isFeedbackConfigured()) return null;
  // Keyed so that moving to another lesson never carries answers with it.
  return <FeedbackForm key={slug} slug={slug} questions={questions} />;
}

type State = "editing" | "empty" | "sending" | "failed" | "sent";

function FeedbackForm({ slug, questions }: { slug: string; questions: FormQuestions }) {
  const { locale, t } = useLocale();
  const id = useId();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [state, setState] = useState<State>("editing");
  const thanks = useRef<HTMLParagraphElement>(null);
  const items = questions[locale];

  // The button that was pressed is gone once the form is, so focus moves to
  // the message that replaced it.
  useEffect(() => {
    if (state === "sent") thanks.current?.focus();
  }, [state]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (state === "sending") return;
    if (Object.keys(answers).length === 0 && comment.trim() === "") {
      setState("empty");
      return;
    }
    setState("sending");
    try {
      await sendFeedback({ section: slug, locale, answers, comment: comment.trim() });
      setState("sent");
    } catch {
      setState("failed");
    }
  };

  const edited = () => {
    if (state === "empty" || state === "failed") setState("editing");
  };

  return (
    <section aria-labelledby={`${id}-title`} className="mt-16 border-t border-(--bd) pt-10">
      <h2 id={`${id}-title`} className="font-display text-display-md text-(--ink)">
        {t("lesson.feedback.title")}
      </h2>
      {state === "sent" ? (
        <p ref={thanks} tabIndex={-1} role="status" className="mt-3 text-sm text-(--text-secondary) focus-ring">
          {t("lesson.feedback.sent")}
        </p>
      ) : (
        <form onSubmit={send} noValidate>
          <p className="mt-3 text-sm text-(--text-secondary) text-pretty">{t("lesson.feedback.intro")}</p>
          {items.map((q) => (
            <fieldset key={q.id} className="m-0 mt-8 min-w-0 border-0 p-0">
              <legend className="mb-3 p-0 text-base font-medium text-(--ink) text-pretty">{q.text}</legend>
              <div className="grid gap-2">
                {q.options.map((o) => {
                  const picked = answers[q.id] === o.id;
                  return (
                    <label
                      key={o.id}
                      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3.5 py-2.5 text-sm interactive ${
                        picked
                          ? "border-(--accent) bg-(--surface-accent-subtle) text-(--text-primary)"
                          : "border-(--bd) text-(--text-secondary) hover:bg-(--surface-accent-subtle)"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`${id}-${q.id}`}
                        value={o.id}
                        checked={picked}
                        onChange={() => {
                          setAnswers((now) => ({ ...now, [q.id]: o.id }));
                          edited();
                        }}
                        className="h-4 w-4 shrink-0 accent-accent focus-ring"
                      />
                      <span className="min-w-0">{o.text}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <label htmlFor={`${id}-comment`} className="mt-8 block text-base font-medium text-(--ink)">
            {t("lesson.feedback.comment")}
          </label>
          <p id={`${id}-comment-hint`} className="mt-1 text-sm text-caption">
            {t("lesson.feedback.commentHint")}
          </p>
          <textarea
            id={`${id}-comment`}
            aria-describedby={`${id}-comment-hint`}
            value={comment}
            onChange={(e) => {
              setComment(e.target.value);
              edited();
            }}
            rows={4}
            maxLength={MAX_COMMENT_CHARS}
            // 16px on a phone (text-base is 15px here): iOS zooms the page into
            // any smaller field.
            className="mt-3 w-full resize-y rounded-control border border-(--bd) bg-(--field) px-3 py-2.5 text-[16px] text-(--ink) focus-ring md:text-sm"
          />
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button
              type="submit"
              // aria-disabled, not disabled: a button disabled while it holds
              // focus drops the focus to the page.
              aria-disabled={state === "sending"}
              className="inline-flex min-h-11 items-center rounded-control surface-accent px-5 py-2.5 text-sm font-medium interactive focus-ring aria-disabled:opacity-60"
            >
              {state === "sending" ? t("lesson.feedback.sending") : t("lesson.feedback.send")}
            </button>
            {Object.keys(answers).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  edited();
                }}
                className="min-h-11 text-sm text-(--text-secondary) underline underline-offset-2 focus-ring rounded"
              >
                {t("lesson.feedback.clear")}
              </button>
            )}
            <p role="status" className="text-sm text-(--text-secondary)">
              {state === "empty" ? t("lesson.feedback.empty") : state === "failed" ? t("lesson.feedback.failed") : ""}
            </p>
          </div>
        </form>
      )}
    </section>
  );
}
