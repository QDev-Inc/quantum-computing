"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/i18n";
import { LocaleLink } from "./locale-link";

/**
 * A glossary term in a lesson's prose (rehype-glossary-links). It reads as the
 * sentence around it, with a dotted underline to say there is a definition
 * behind it (globals.css). Not prefetched: a lesson holds dozens of these and a
 * reader follows few. Following one and coming back returns the reader to
 * their line (lesson-position.ts).
 */
export function GlossaryLink({ href, term, children }: { href: string; term: string; children: ReactNode }) {
  const { t } = useLocale();
  return (
    <LocaleLink href={href} prefetch={false} data-glossary-term={term} title={t("lesson.glossaryLink", { term })} className="focus-ring">
      {children}
    </LocaleLink>
  );
}
