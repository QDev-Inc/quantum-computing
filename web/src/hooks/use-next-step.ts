"use client";

import { useMemo, useSyncExternalStore } from "react";
import { subscribeRead } from "@/lib/chapter-store";
import { readNextLesson, type NextLesson } from "@/lib/next-step";
import { dueCount, getAllCardStates, subscribe } from "@/lib/review-store";
import { epochDay } from "@/lib/review-schedule";
import { nextDue } from "@/lib/runbook";

/** Progress (completion, cards) and the reading bookmarks both move the answer. */
function subscribeBoth(callback: () => void): () => void {
  const offProgress = subscribe(callback);
  const offRead = subscribeRead(callback);
  return () => {
    offProgress();
    offRead();
  };
}

const lessonSnapshot = () => JSON.stringify(readNextLesson());

/** The lesson to open next; null when all are finished, undefined before storage can be read. */
export function useNextLesson(): NextLesson | null | undefined {
  const snapshot = useSyncExternalStore(subscribeBoth, lessonSnapshot, () => "");
  return useMemo(
    () => (snapshot ? (JSON.parse(snapshot) as NextLesson | null) : undefined),
    [snapshot],
  );
}

/** Cards due now; 0 before storage can be read. */
export function useDueCount(): number {
  return useSyncExternalStore(subscribe, () => dueCount(), () => 0);
}

const dueSnapshot = () => {
  const next = nextDue(getAllCardStates(), epochDay(Date.now()));
  return next ? `${next.day}|${next.count}` : "";
};

/** The next day a card comes due (an epoch-day, UTC) and how many do, or null. */
export function useNextDue(): { day: number; count: number } | null {
  const snapshot = useSyncExternalStore(subscribe, dueSnapshot, () => "");
  return useMemo(() => {
    if (!snapshot) return null;
    const [day, count] = snapshot.split("|").map(Number);
    return { day, count };
  }, [snapshot]);
}
