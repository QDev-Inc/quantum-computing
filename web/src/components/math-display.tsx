"use client";

import type { ReactNode } from "react";
import { useScrollRegion } from "@/hooks/use-scroll-region";
import { useLocale } from "@/i18n";

/**
 * A display equation in a lesson (`$$…$$`).
 *
 * KaTeX never wraps a line, so an equation wider than the column scrolls
 * sideways in its own box rather than dragging the page with it. This makes
 * that box reachable: when the equation overflows it becomes a focusable
 * region with a label, so the arrow keys scroll it, and when it fits it adds
 * no tab stop (the house rule in useScrollRegion).
 *
 * Still a <span> with KaTeX's class: an equation can sit inside a paragraph,
 * and KaTeX's stylesheet lays it out by that class.
 */
export function MathDisplay({ children }: { children?: ReactNode }) {
  const { t } = useLocale();
  const { regionProps } = useScrollRegion<HTMLSpanElement>(t("lesson.equationRegion"));
  return (
    <span {...regionProps} className={`katex-display ${regionProps.className}`}>
      {children}
    </span>
  );
}
