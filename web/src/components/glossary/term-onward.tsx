"use client";

import { TransitionLink } from "@/components/transition-link";
import type { TermOnward as Onward } from "@/lib/glossary-lessons";
import { useLocale } from "@/i18n";

/**
 * Where a term page leads: the chapter that teaches the term, and for a gate
 * or a state the playground with a circuit that shows it. Someone who arrived
 * from a search has read one definition; these are the two ways to go on.
 */
export function TermOnward({ onward }: { onward: Onward }) {
  const { t } = useLocale();
  const section = t(`glossaryUi.short.${onward.section}`);
  return (
    <section aria-labelledby="term-onward" data-term-onward className="mt-10 border-t border-(--border-hairline) pt-6">
      <h2 id="term-onward" className="font-display text-display-md tracking-tight text-(--ink)">
        {t("glossaryUi.onwardHeading")}
      </h2>
      <ul role="list" className="mt-3 flex flex-col gap-3">
        <li>
          <TransitionLink href={onward.lessonHref} className="text-action focus-ring rounded-xs">
            {onward.chapter
              ? t("glossaryUi.learnIt", { section, chapter: onward.chapter })
              : t("glossaryUi.openLesson", { section })}
          </TransitionLink>
        </li>
        {onward.playgroundHref && (
          <li>
            <TransitionLink href={onward.playgroundHref} className="text-action focus-ring rounded-xs">
              {t("glossaryUi.tryIt")}
            </TransitionLink>
          </li>
        )}
      </ul>
    </section>
  );
}
