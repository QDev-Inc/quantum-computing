"use client";

import { createContext, useCallback, useContext, type RefObject } from "react";
import type { CardLocation } from "./review-store";

/**
 * Where on the site a review card was met: the lesson chapter around it.
 *
 * /review shows a card with no way back to the page that taught it. A lesson
 * chapter provides this context to everything inside it, and each card widget
 * reads it when it caches its content, so a card that is forgotten later can
 * say "Re-read: <chapter>".
 *
 * It is only ever true inside a chapter on a lesson page. /review mounts the
 * same widgets with no chapter around them, and they cache their content
 * again there, so the reader returns nothing on that surface and the store
 * keeps the location it already has (see setCardContent).
 */
export interface ChapterLocation {
  /** The chapter heading's id: the fragment a link to the chapter uses. */
  slug: string;
  /** The element holding the chapter's title, read as plain text. */
  title: RefObject<HTMLElement | null>;
}

export const ChapterLocationContext = createContext<ChapterLocation | null>(null);

/**
 * A reader for the enclosing chapter's location, to spread into the content a
 * widget caches. Call the reader inside an effect: it looks at the address bar.
 */
export function useCardLocation(surface: "lesson" | "review" = "lesson"): () => CardLocation {
  const where = useContext(ChapterLocationContext);
  return useCallback(() => {
    if (surface === "review" || !where) return {};
    const path = window.location.pathname;
    if (!path.startsWith("/learn/")) return {};
    const chapter = where.title.current?.textContent?.trim();
    return {
      href: `${path}#${encodeURIComponent(where.slug)}`,
      ...(chapter ? { chapter } : {}),
    };
  }, [surface, where]);
}
