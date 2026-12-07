import Link from "next/link";
import type { ReactNode } from "react";

/**
 * One feature band on the welcome page: the two-column kicker / display
 * headline / body / text-action scaffold beside a visual. Every band flows
 * through this single component, so band styling can never fork between
 * them.
 */
export interface FeatureBandProps {
  kicker: string;
  title: string;
  body: string;
  href: string;
  linkLabel: string;
  /** The right (or left, when flipped) column: a 3D figure, a product
      mock — any ReactNode. */
  visual: ReactNode;
  flip?: boolean;
}

export function Band({ kicker, title, body, href, linkLabel, visual, flip }: FeatureBandProps) {
  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-16 items-center">
      <div className={`min-w-0 ${flip ? "lg:order-2" : ""}`}>
        <p className="eyebrow mb-3">
          {kicker}
        </p>
        <h3 className="font-display text-display-lg text-(--text-primary) text-balance">
          {title}
        </h3>
        <p className="mt-4 max-w-[36em] text-base text-(--text-secondary)">
          {body}
        </p>
        <Link href={href} className="text-action mt-8 inline-block focus-ring rounded-xs">
          {linkLabel}
        </Link>
      </div>
      <div className={`min-w-0 ${flip ? "lg:order-1" : ""}`}>{visual}</div>
    </div>
  );
}
