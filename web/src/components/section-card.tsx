"use client";

import { TransitionLink } from "@/components/transition-link";
import { useLocale } from "@/i18n";

interface SectionCardProps {
  slug: string;
  index: number;
  title: string;
  summary: string;
  notebookCount: number;
  /** Intercept the click (the welcome page's sign-up gate). Call
      e.preventDefault() to stop navigation; the href stays real so new-tab
      and copy-link keep native link semantics. Note: since the platform
      AuthWall (a72b705), a signed-out arrival at that href passes through
      the wall (redirect to /login?mode=signup&next=…) before reaching the
      section — and a configured no-JS visit holds on the prerendered gate
      screen, which needs client JS to resolve. */
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  /** Set when a click opens a dialog instead of navigating. */
  hasPopup?: boolean;
}

// One row on a hairline, as quantumdev.io lists its posts: the index in mono
// like a wire label, the title, one line of summary, and the notebook count in
// mono at the end. The whole row is the link.
export const curriculumRow =
  "group grid gap-x-8 gap-y-2 border-t border-(--border-hairline) py-6 md:grid-cols-[4ch_minmax(0,1fr)_minmax(0,1.6fr)_auto] md:items-baseline hover:bg-(--surface-accent-subtle) interactive focus-ring";

export function SectionCard({
  slug,
  index,
  title,
  summary,
  notebookCount,
  onClick,
  hasPopup,
}: SectionCardProps) {
  const { t } = useLocale();

  return (
    <TransitionLink
      href={`/learn/${slug}`}
      onClick={onClick}
      aria-haspopup={hasPopup ? "dialog" : undefined}
      aria-label={t("widgets.sectionCard.aria", { title, n: String(index).padStart(2, "0") })}
      className={curriculumRow}
    >
      <span aria-hidden="true" className="mono-label">
        {String(index).padStart(2, "0")}
      </span>
      <h3 className="font-display text-xl font-medium text-(--text-primary) text-balance">
        {title}
      </h3>
      <p className="max-w-[36em] text-sm text-(--text-secondary) line-clamp-3">{summary}</p>
      <span aria-hidden="true" className="mono-label tabular-nums md:text-right">
        {t("home.notebookCount", { count: notebookCount }, notebookCount)}
      </span>
    </TransitionLink>
  );
}
