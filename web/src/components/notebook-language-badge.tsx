"use client";

import { useLocale } from "@/i18n";

/** The language every notebook is written in. */
export const NOTEBOOK_LANGUAGE = "en";

/**
 * The mark beside anything that opens a notebook, for a reader whose language
 * is not the notebooks' own. Renders nothing for an English reader.
 *
 * It is the design system's badge (`.badge`). The letters are the mark; a
 * screen reader gets the phrase instead of two spelled-out letters.
 */
export function NotebookLanguageBadge({ className = "" }: { className?: string }) {
  const { t, locale } = useLocale();
  if (locale === NOTEBOOK_LANGUAGE) return null;
  return (
    <span data-notebook-language={NOTEBOOK_LANGUAGE} className={`badge ${className}`}>
      <span aria-hidden="true">{t("lesson.notebookLanguageBadge")}</span>
      <span className="sr-only">{t("lesson.notebookLanguageName")}</span>
    </span>
  );
}
