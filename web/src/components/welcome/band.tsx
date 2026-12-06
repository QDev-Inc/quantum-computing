import Link from "next/link";
import type { ReactNode } from "react";

/**
 * One feature band on the welcome page: the two-column kicker / display
 * headline / body / arrow-link scaffold beside a visual. Every band — the
 * three photo bands AND the AI-tutor mock band — flows through this single
 * component, so band styling can never fork between them again (the tutor
 * band used to hand-copy ~70 lines of this markup inline).
 */
export interface FeatureBandProps {
  kicker: string;
  title: string;
  body: string;
  href: string;
  linkLabel: string;
  /** The right (or left, when flipped) column: a framed image, a product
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

/** The framed photographic visual the three image bands share. */
export function BandImage({ src, alt }: { src: string; alt: string }) {
  return (
    // A photograph in a 1px outline. The system is monochrome, so the image is
    // shown without its hue.
    <div className="overflow-hidden rounded-card border border-(--border-default)">
      {/* eslint-disable-next-line @next/next/no-img-element -- static export has no image optimizer; assets are pre-sized WebP */}
      <img
        src={src}
        alt={alt}
        width={1280}
        height={853}
        loading="lazy"
        decoding="async"
        className="h-auto w-full grayscale"
      />
    </div>
  );
}
