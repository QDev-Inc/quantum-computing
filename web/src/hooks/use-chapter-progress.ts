"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  lastLessonSnapshot,
  parseProgress,
  progressSnapshot,
  subscribeRead,
} from "@/lib/chapter-store";

/** Chapters read in a lesson, or null for a lesson this browser has not opened. */
export function useChapterProgress(lesson: string): { read: number; total: number } | null {
  const snapshot = useSyncExternalStore(
    subscribeRead,
    () => progressSnapshot(lesson),
    () => "",
  );
  return useMemo(() => parseProgress(snapshot), [snapshot]);
}

/** The lesson this reader was last working through, or null. */
export function useLastLesson(): string | null {
  const slug = useSyncExternalStore(subscribeRead, lastLessonSnapshot, () => "");
  return slug || null;
}
