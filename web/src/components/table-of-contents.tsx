"use client";

import { useEffect, useMemo, useState } from "react";
import type { Heading } from "@/lib/extract-headings";
import { useLocale } from "@/i18n";
import { useChapters } from "@/components/lesson-chapters";

// Track which heading the reader is at. The rootMargin confines intersection
// to the top ~30% of the viewport (the trigger band): the topmost heading in
// the band wins, and once a heading scrolls past the band — while its section
// BODY is being read — it stays active until the next heading takes over.
// Without that retention the highlight would blank for most of any section
// taller than the band (nearly every GUIDE section).
function useActiveHeading(slugs: string[]): string | null {
  const key = slugs.join("|");
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const list = key ? key.split("|") : [];
    const visible = new Set<string>();
    // Headings that crossed above the trigger band — their body is (or was)
    // being read. The deepest one is the fallback when no heading is visible.
    const passed = new Set<string>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).id;
          if (entry.isIntersecting) {
            visible.add(id);
            passed.delete(id);
          } else {
            visible.delete(id);
            // Leaving upward (above the viewport top) = scrolled past the
            // band; leaving downward = not reached yet / scrolled back above.
            if (entry.boundingClientRect.top < 0) passed.add(id);
            else passed.delete(id);
          }
        }
        // Topmost heading inside the band wins; otherwise the last heading
        // that scrolled past it. Null only when nothing has been passed —
        // the intro area above the first tracked heading.
        const topmostVisible = list.find((slug) => visible.has(slug));
        if (topmostVisible) {
          setActive(topmostVisible);
          return;
        }
        for (let i = list.length - 1; i >= 0; i--) {
          if (passed.has(list[i])) {
            setActive(list[i]);
            return;
          }
        }
        setActive(null);
      },
      { rootMargin: "0px 0px -70% 0px", threshold: 0 }
    );

    list.forEach((slug) => {
      const el = document.getElementById(slug);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [key]);

  return active;
}

/**
 * "On this page" outline for the current lesson. Anchors jump to the heading ids
 * the renderer stamps from the same slug source, and the entry for whichever
 * heading is in view is highlighted — an accent segment sliding down a continuous
 * rail — as the reader scrolls.
 */
export function TableOfContents({ headings }: { headings: Heading[] }) {
  const { t } = useLocale();
  const slugs = useMemo(() => headings.map((h) => h.slug), [headings]);
  const active = useActiveHeading(slugs);

  const chapters = useChapters();
  // Which outline entry is which chapter. A long section's parts are chapters
  // too, so the page is asked: each chapter is labelled by its heading's id.
  const [chapterIndex, setChapterIndex] = useState<ReadonlyMap<string, number>>(() => new Map());
  useEffect(() => {
    const map = new Map<string, number>();
    for (const el of document.querySelectorAll<HTMLElement>("[data-chapter-index]")) {
      const id = el.getAttribute("aria-labelledby");
      if (id) map.set(id, Number(el.dataset.chapterIndex));
    }
    // Read from the rendered lesson, which only exists after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChapterIndex(map);
  }, [slugs]);

  if (headings.length === 0) return null;

  return (
    <nav aria-label={t("lesson.onThisPage")} className="text-sm">
      <p className="eyebrow mb-3">
        {t("lesson.onThisPage")}
      </p>
      <ul className="space-y-px border-l border-(--bd)">
        {headings.map((h) => {
          const isActive = active === h.slug;
          return (
            <li key={h.slug}>
              <a
                href={`#${h.slug}`}
                aria-current={isActive ? "location" : undefined}
                className={`-ml-px block border-l-2 py-1 leading-snug transition-[color,border-color] duration-200 focus-ring ${
                  h.level === 3 ? "pl-6" : "pl-4"
                } ${
                  isActive
                    ? "border-(--border-accent) text-(--text-primary) font-medium"
                    : "border-transparent text-(--mut) hover:border-(--bd-2) hover:text-(--ink)"
                }`}
              >
                {h.text}
                {chapters && chapterIndex.has(h.slug) && chapters.read.has(chapterIndex.get(h.slug)!) && (
                  <>
                    <span
                      aria-hidden="true"
                      className="ml-2 inline-block size-1.5 bg-(--text-primary) align-middle"
                    />
                    <span className="sr-only"> ({t("lesson.chapterRead")})</span>
                  </>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
