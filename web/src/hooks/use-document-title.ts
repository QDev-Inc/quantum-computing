"use client";

import { useEffect } from "react";

/**
 * Show `title` in the browser tab while the caller is mounted; `null` leaves
 * the tab alone.
 *
 * The static export writes one <title> per page, in English. A page that
 * renders in another language from a saved preference (a lesson) has no other
 * way to name its tab in that language.
 *
 * The framework owns <title> and writes it again after this runs: once while
 * the page hydrates, and on every move between pages. So the head is watched,
 * and a title written by anyone else is remembered as the one to give back,
 * then replaced. On the way out that remembered title returns, which after a
 * move to another page is that page's own.
 *
 * Taking the tab back is bounded. Something else may also hold a title in
 * place (a second caller, a browser extension that renames tabs), and two
 * writers that each answer the other never let the page reach its next task.
 * After RETAKE_LIMIT takes inside RETAKE_WINDOW_MS the hook stops watching and
 * the other writer's title stays.
 */
export const RETAKE_LIMIT = 4;
export const RETAKE_WINDOW_MS = 2000;

export function useDocumentTitle(title: string | null): void {
  useEffect(() => {
    if (title === null) return;
    let before = document.title;
    document.title = title;
    let retakes = 0;
    let windowStart = 0;
    const observer = new MutationObserver(() => {
      if (document.title === title) return;
      before = document.title;
      const now = Date.now();
      if (now - windowStart > RETAKE_WINDOW_MS) {
        windowStart = now;
        retakes = 0;
      }
      if (retakes >= RETAKE_LIMIT) {
        observer.disconnect();
        return;
      }
      retakes += 1;
      document.title = title;
    });
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      if (document.title === title) document.title = before;
    };
  }, [title]);
}
