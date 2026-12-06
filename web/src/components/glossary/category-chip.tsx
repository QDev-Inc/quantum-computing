"use client";

import { TransitionLink } from "@/components/transition-link";
import { getSectionBySlug } from "@/lib/sections";
import type { SectionSlug } from "@/lib/glossary";
import { useLocale } from "@/i18n";

// The chip linking a glossary term to the lesson that teaches it.
export function CategoryChip({ section }: { section: SectionSlug }) {
  const { t } = useLocale();
  const s = getSectionBySlug(section);
  const label = t(`glossaryUi.short.${section}`);
  return (
    <TransitionLink
      href={`/learn/${section}`}
      className="bg-(--surface-accent-subtle) text-(--text-primary) rounded-chip px-2 py-0.5 text-xs font-medium interactive focus-ring"
    >
      {label.startsWith("glossaryUi.") ? (s?.title ?? section) : label}
    </TransitionLink>
  );
}
