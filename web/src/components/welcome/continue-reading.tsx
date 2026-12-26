"use client";

import Link from "next/link";
import { NextLessonLink } from "@/components/next-lesson-link";
import { useDueCount, useNextLesson } from "@/hooks/use-next-step";
import { useLocale } from "@/i18n";

/**
 * For a reader who has been here before: one line under the home page's
 * actions with what to do next. Cards that are due come first, then the
 * lesson they are in or the one after it (lib/next-step). A lesson opens at
 * its first unread chapter by itself. A first-time visitor sees nothing.
 */
export function ContinueReading() {
  const { t } = useLocale();
  const due = useDueCount();
  const next = useNextLesson();
  if (next === undefined) return null;
  if (due === 0 && next?.kind === "start") return null;

  return (
    <div className="mt-6 flex flex-wrap items-baseline gap-x-8 gap-y-2" data-continue-reading>
      {due > 0 && (
        <Link href="/review" className="text-action focus-ring rounded-xs">
          {t("home.reviewFirst", { count: due }, due)}
        </Link>
      )}
      <NextLessonLink whenNew="nothing" />
    </div>
  );
}
