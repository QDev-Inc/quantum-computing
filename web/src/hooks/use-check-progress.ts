"use client";

import { useMemo, useSyncExternalStore } from "react";
import { subscribe as subscribeProgress } from "@/lib/review-store";
import { subscribeRead } from "@/lib/chapter-store";
import { checkCounts, checkMarks, countMarks, showsChecks, type CheckCounts } from "@/lib/check-progress";
import { isSectionComplete } from "@/lib/progress-store";
import { parseProgress, progressSnapshot } from "@/lib/chapter-store";
import { sectionCheckIds } from "@/lib/check-map";

/**
 * Grades arrive on the progress channel, and so does a graded miss
 * (check-attempts). A restore from file or another tab writes the `ql-*`
 * marks directly, which the bookmark channel reports.
 */
function subscribe(callback: () => void): () => void {
  const offProgress = subscribeProgress(callback);
  const offRead = subscribeRead(callback);
  return () => {
    offProgress();
    offRead();
  };
}

/**
 * One mark per card ("-" untried, "t" tried, "r" retained), or "" on the
 * server and the first client render, where storage cannot be read.
 */
export function useCheckMarks(ids: readonly string[]): string {
  return useSyncExternalStore(
    subscribe,
    () => checkMarks(ids),
    () => "",
  );
}

/** A section's check counts, or null where it has none or storage is not readable yet. */
export function useSectionChecks(slug: string): CheckCounts | null {
  const ids = useMemo(() => sectionCheckIds(slug), [slug]);
  const marks = useCheckMarks(ids);
  return useMemo(() => (marks ? countMarks(marks) : null), [marks]);
}

/**
 * Whether any of these sections shows its check count, which is when the
 * line that explains "tried" and "retained" belongs on the page. false on the
 * server and the first client render.
 */
export function useAnyChecksShown(slugs: readonly string[]): boolean {
  const key = slugs.join("|");
  return useSyncExternalStore(
    subscribe,
    () =>
      key.split("|").some((slug) => {
        const started = isSectionComplete(slug) || (parseProgress(progressSnapshot(slug))?.read ?? 0) > 0;
        return showsChecks(checkCounts(sectionCheckIds(slug)), started);
      }),
    () => false,
  );
}
