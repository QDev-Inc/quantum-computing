"use client";

import Link from "next/link";
import { useChapterProgress, useLastLesson } from "@/hooks/use-chapter-progress";
import { getSectionBySlug } from "@/lib/sections";
import { sectionTitle, useLocale } from "@/i18n";

/**
 * For a reader who has been here before: one line under the home page's
 * actions that takes them back to the lesson they were in. The lesson opens
 * at its first unread chapter by itself. A first-time visitor sees nothing.
 */
export function ContinueReading() {
  const { t } = useLocale();
  const slug = useLastLesson();
  const progress = useChapterProgress(slug ?? "");
  const section = slug ? getSectionBySlug(slug) : undefined;
  if (!section || !progress) return null;

  const finished = progress.read >= progress.total;
  return (
    <p className="mt-6 flex flex-wrap items-baseline gap-x-4 gap-y-1" data-continue-reading>
      <Link href={`/learn/${section.slug}`} className="text-action focus-ring rounded-xs">
        {t(finished ? "home.continueReview" : "home.continueReading", {
          title: sectionTitle(t, section.slug, section.title),
        })}
      </Link>
      <span className="mono-label tabular-nums">
        {t("lesson.chaptersRead", { read: progress.read, total: progress.total })}
      </span>
    </p>
  );
}
