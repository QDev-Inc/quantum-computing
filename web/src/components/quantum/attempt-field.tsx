"use client";

import { useState, type ReactNode } from "react";
import { EyebrowLabel } from "./error-card";
import { useLocale } from "@/i18n";

/**
 * A place to write an answer before looking at the model one, on the
 * self-rated cards (quiz questions and recall cards). Those cards reveal the
 * answer on request, so nothing stood between the question and the answer.
 *
 * The field is optional and is NOT graded. What is typed lives in the
 * parent's React state and nowhere else: it has no `name`, sits in no form,
 * and is never written to storage or sent anywhere. It is gone on reload.
 *
 * Imports the lean ./error-card, like quiz and review-card, so it adds
 * nothing to their chunks.
 */
export function AttemptField({
  id,
  value,
  onChange,
  question,
  describedBy,
  promptId,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** The question's number, where a page holds several fields. */
  question?: number;
  /**
   * The id of an AttemptNote already on the page. A list of fields shares
   * one note; without this the field carries its own.
   */
  describedBy?: string;
  /**
   * The id of the prompt this field answers, on a card that stands alone (a
   * recall card). The prompt joins the field's name, so several cards on one
   * page are told apart by a screen reader. Such a card carries its own note,
   * which stays out of sight until the field is in use: a lesson holds many
   * of these cards, and the same line under every one is noise. It is always
   * the field's description.
   */
  promptId?: string;
}) {
  const { t } = useLocale();
  const [focused, setFocused] = useState(false);
  const noteId = describedBy ?? `${id}-note`;
  const labelId = `${id}-label`;
  const quiet = promptId !== undefined && !focused && value === "";
  return (
    <div className="mt-3">
      <label id={labelId} htmlFor={id} className="mb-1 block text-[11px] text-caption">
        {t("attempt.label")}
        {/* The number is for a screen reader moving between fields. */}
        {question !== undefined && <span className="sr-only">{t("attempt.labelQuestion", { n: question })}</span>}
      </label>
      <textarea
        id={id}
        data-attempt
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-labelledby={promptId !== undefined ? `${labelId} ${promptId}` : undefined}
        aria-describedby={noteId}
        className="w-full resize-y rounded-control border border-(--bd) bg-(--field) px-3 py-2 text-sm leading-relaxed text-(--ink) focus-ring"
      />
      {describedBy === undefined && <AttemptNote id={noteId} className={quiet ? "sr-only" : "mt-1"} />}
    </div>
  );
}

/** Where what is written goes: nowhere. Every field is described by one. */
export function AttemptNote({ id, className = "" }: { id: string; className?: string }) {
  const { t } = useLocale();
  return (
    <p id={id} className={`text-[11px] text-caption ${className}`}>
      {t("attempt.note")}
    </p>
  );
}

/**
 * The model answer, with what the learner wrote beside it when they wrote
 * something. The learner's text is a plain outlined box and the model answer
 * the reveal panel: two forms, so neither needs a colour to be told apart.
 */
export function AttemptCompare({ attempt, children }: { attempt: string; children: ReactNode }) {
  const { t } = useLocale();
  const written = attempt.trim();
  if (!written) return <>{children}</>;
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <div data-attempt-shown className="rounded-control border border-(--bd) px-3.5 py-3">
        <EyebrowLabel strong className="mb-1 block">
          {t("attempt.yours")}
        </EyebrowLabel>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-(--mut)">{written}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
