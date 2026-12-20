"use client";

import { useEffect, useState } from "react";
import { readNotebookStatuses, type NotebookStatus } from "@/lib/lab-saves";

/**
 * How often the saved copies are read again while the lesson is in view. The
 * lab autosaves every two minutes, so a result shows within this long of the
 * save without the learner doing anything.
 */
export const LAB_READ_INTERVAL_MS = 15_000;

/**
 * What the lab has saved for a lesson's notebooks, by filename: whether each
 * saved copy is the current course version, and which exercises passed in it.
 * Null until read, and null while the site has no readable lab index.
 *
 * The lab runs in another tab or window and saves on its own schedule, and no
 * event tells this page that it did. So the saved copies are read again:
 *
 *   - each time the lesson's tab comes back into view or takes focus, when the
 *     published index is fetched again too;
 *   - every LAB_READ_INTERVAL_MS while the tab is visible, for a learner who
 *     keeps the lesson in view (two windows side by side, or back from the lab
 *     before its autosave). A hidden tab does not read.
 *
 * It only ever reads.
 */
export function useLabNotebooks(
  dirName: string,
  filenames: string[],
): Record<string, NotebookStatus> | null {
  const [statuses, setStatuses] = useState<Record<string, NotebookStatus> | null>(null);
  const key = filenames.join("\n");

  useEffect(() => {
    const names = key ? key.split("\n") : [];
    if (names.length === 0) return;
    let live = true;
    let reading = false;
    // A request that arrived while a read was under way: run once more after it.
    let queued: { refresh: boolean } | null = null;
    let shown = "";
    let timer: ReturnType<typeof setInterval> | null = null;

    const read = async (refresh: boolean) => {
      if (reading) {
        queued = { refresh: refresh || (queued?.refresh ?? false) };
        return;
      }
      reading = true;
      try {
        const next = await readNotebookStatuses(dirName, names, { refresh });
        const serialized = JSON.stringify(next);
        // The same answer again is not a new state: nothing re-renders.
        if (live && serialized !== shown) {
          shown = serialized;
          setStatuses(next);
        }
      } catch {
        // Unreadable storage: the cards keep what they last showed.
      } finally {
        reading = false;
        const again = queued;
        queued = null;
        if (again && live) void read(again.refresh);
      }
    };

    const visible = () => document.visibilityState === "visible";
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const start = () => {
      if (timer === null) timer = setInterval(() => void read(false), LAB_READ_INTERVAL_MS);
    };
    const onChange = () => {
      if (!visible()) {
        stop();
        return;
      }
      start();
      void read(true);
    };

    void read(false);
    if (visible()) start();
    document.addEventListener("visibilitychange", onChange);
    window.addEventListener("focus", onChange);
    window.addEventListener("pageshow", onChange);
    return () => {
      live = false;
      stop();
      document.removeEventListener("visibilitychange", onChange);
      window.removeEventListener("focus", onChange);
      window.removeEventListener("pageshow", onChange);
    };
  }, [dirName, key]);

  return statuses;
}
