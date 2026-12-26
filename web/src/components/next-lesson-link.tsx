"use client";

import { LocaleLink } from "@/components/locale-link";
import { WHERE_TO_START_HREF } from "@/lib/start-here";
import { getSectionBySlug } from "@/lib/sections";
import { useNextLesson } from "@/hooks/use-next-step";
import { sectionTitle, useLocale } from "@/i18n";

/**
 * The reader's next lesson as a text link, with the chapter it opens at.
 * `whenNew` is what a reader who has opened no lesson gets: a link to the
 * home page's "Where to start", or nothing.
 */
export function NextLessonLink({ whenNew = "start" }: { whenNew?: "start" | "nothing" }) {
  const { t } = useLocale();
  const next = useNextLesson();
  if (next === undefined) return null;

  if (next === null) {
    return (
      <span className="text-sm text-(--text-secondary)">
        {t("nextStep.allRead")}{" "}
        <LocaleLink href="/workspace" className="text-action focus-ring rounded-xs">
          {t("nextStep.seeProgress")}
        </LocaleLink>
      </span>
    );
  }
  if (next.kind === "start") {
    if (whenNew === "nothing") return null;
    return (
      <LocaleLink href={WHERE_TO_START_HREF} className="text-action focus-ring rounded-xs">
        {t("nextStep.start")}
      </LocaleLink>
    );
  }
  const title = sectionTitle(t, next.slug, getSectionBySlug(next.slug)?.title ?? next.slug);
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-4 gap-y-1">
      {/* The wrapper keeps the link inline, so its underline follows the
          words when a long title takes two lines. */}
      <span>
        <LocaleLink href={`/learn/${next.slug}`} data-next-lesson className="text-action focus-ring rounded-xs">
          {t(next.kind === "continue" ? "home.continueReading" : "home.nextLesson", { title })}
        </LocaleLink>
      </span>
      {next.chapter !== null && next.total !== null && (
        <span className="mono-label tabular-nums">
          {t("lesson.chapterOf", { n: next.chapter, total: next.total })}
        </span>
      )}
    </span>
  );
}
