"use client";

import { TransitionLink } from "@/components/transition-link";
import { curriculumRow } from "@/components/section-card";
import { useLocale } from "@/i18n";

// Companion resource row. The same row as a curriculum section, with a
// "Reference" label where a section carries its index, so it reads as a
// sibling resource rather than a numbered module.
//
// `href` is overridable so CurriculumGrid can gate signed-out clicks the same
// way it gates the sibling section rows: /glossary sits behind the AuthWall,
// and identical-looking rows in one list must not bounce the same visitor
// two different ways.
export function GlossaryCard({ href = "/glossary" }: { href?: string }) {
  const { t } = useLocale();
  return (
    <TransitionLink href={href} aria-label={t("home.glossaryAria")} className={curriculumRow}>
      <span aria-hidden="true" className="mono-label">
        A–Z
      </span>
      <div>
        <p className="eyebrow mb-2">{t("home.glossaryEyebrow")}</p>
        <h3 className="font-display text-xl font-medium text-(--text-primary)">
          {t("home.glossaryTitle")}
        </h3>
      </div>
      <p className="max-w-[36em] text-sm text-(--text-secondary) line-clamp-3">
        {t("home.glossaryBody")}
      </p>
      <span aria-hidden="true" className="mono-label md:text-right">
        {t("home.glossaryCta")}
      </span>
    </TransitionLink>
  );
}
