"use client";

import { useMemo, useSyncExternalStore } from "react";
import { subscribe } from "@/lib/review-store";
import { checkMarks, countMarks, type CheckCounts } from "@/lib/check-progress";
import { sectionCheckIds } from "@/lib/check-map";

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
