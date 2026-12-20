"use client";

import { useEffect, useState } from "react";
import { readNotebookStatuses, type NotebookStatus } from "@/lib/lab-saves";

/**
 * What the lab has saved for a lesson's notebooks, by filename: whether each
 * saved copy is the current course version, and which exercises passed in it.
 * Null until read, and null for good when the site has no lab index.
 *
 * The lab opens in another tab and saves on its own schedule, so this reads
 * again each time the lesson's tab comes back into view. It only ever reads.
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
    const read = async () => {
      if (reading) return;
      reading = true;
      try {
        const next = await readNotebookStatuses(dirName, names);
        if (live) setStatuses(next);
      } catch {
        // Unreadable storage: the cards keep what they last showed.
      } finally {
        reading = false;
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void read();
    };
    void read();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, [dirName, key]);

  return statuses;
}
