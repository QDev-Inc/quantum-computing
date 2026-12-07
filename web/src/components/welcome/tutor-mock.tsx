"use client";

import { useLocale } from "@/i18n";

/**
 * The AI-tutor band's visual: a working mock of the actual Ask-the-margin
 * panel rather than a photo — it shows the product interaction itself, costs
 * no asset bytes, and follows the theme. Decorative (aria-hidden); the band
 * copy beside it carries the facts.
 */
export function TutorMock() {
  const { t } = useLocale();
  return (
    <div
      aria-hidden="true"
      className="glass rounded-card overflow-hidden p-6 sm:p-8"
    >
      <div className="flex items-center justify-between gap-4 mb-5">
        <p className="eyebrow">{t("home.tutorMockTitle")}</p>
        <span className="flex items-center gap-1">
          <kbd className="rounded-sm border border-(--border-default) px-1.5 py-0.5 font-mono text-[11px] text-(--text-secondary)">
            Cmd
          </kbd>
          <kbd className="rounded-sm border border-(--border-default) px-1.5 py-0.5 font-mono text-[11px] text-(--text-secondary)">
            K
          </kbd>
        </span>
      </div>
      <p className="mb-2 font-mono text-[11px] text-(--text-secondary)">
        {t("home.tutorMockReading")}
      </p>
      <div className="rounded-sm border border-(--border-default) bg-(--bg-surface) px-4 py-3 text-sm text-(--text-primary)">
        {t("home.tutorMockQuestion")}
      </div>
      <p className="mt-4 text-sm leading-relaxed text-(--text-body)">
        {t("home.tutorMockAnswer")}
        <span className="ml-0.5 inline-block h-[1em] w-px translate-y-[2px] bg-(--text-primary)" />
      </p>
    </div>
  );
}
