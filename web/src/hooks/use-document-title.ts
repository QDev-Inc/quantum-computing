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
 */
export function useDocumentTitle(title: string | null): void {
  useEffect(() => {
    if (title === null) return;
    let before = document.title;
    const apply = () => {
      if (document.title === title) return;
      before = document.title;
      document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      if (document.title === title) document.title = before;
    };
  }, [title]);
}
