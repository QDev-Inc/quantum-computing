import type { ReactNode } from "react";

/**
 * The welcome head, set as quantumdev.io sets a page head: hung from the page
 * edge on the canvas, two mono lines above a statement in Sora, one line of
 * body-large under it, then the actions. The system's 32px measurement grid
 * is the only ornament.
 *
 * The first mono line must state something the product really does. Hardware
 * runs are not currently available (the pricing and credentials copy says so,
 * test-guarded), so it names the in-browser simulator, which is live.
 */
export function WelcomeHero({
  eyebrow,
  headlineLead,
  headlineDimPre,
  headlineDimPost,
  subtitle,
  ctas,
  hudLive,
  hudCounts,
  microBadges,
}: {
  eyebrow: string;
  headlineLead: string;
  /** Second half of the headline, split around the mono |0⟩ ket. */
  headlineDimPre: string;
  headlineDimPost: string;
  subtitle: string;
  ctas: ReactNode;
  /** Left mono line (must state something the product really does). */
  hudLive: string;
  /** Right mono line, derived from the manifest counts. */
  hudCounts: string;
  /** The status labels under the actions ("Free", "In-browser", "No install"). */
  microBadges: string[];
}) {
  return (
    <section className="relative border-b border-(--border-hairline)">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid-dots" />
      <div className="relative px-5 pt-8 pb-20 md:px-8 md:pb-24">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <p className="mono-label">{hudLive}</p>
          <p className="mono-label">{hudCounts}</p>
        </div>

        <p className="eyebrow mt-20 md:mt-28">{eyebrow}</p>
        <h1 className="mt-5 max-w-[16em] font-display text-display-2xl text-(--text-primary) text-balance">
          {headlineLead}{" "}
          <span className="text-(--text-secondary)">
            {headlineDimPre}{" "}
            <span className="font-mono font-light tracking-normal whitespace-nowrap">|0⟩</span>{" "}
            {headlineDimPost}
          </span>
        </h1>
        <p className="mt-6 max-w-[36em] text-lg text-(--text-secondary) text-pretty">
          {subtitle}
        </p>

        <div className="mt-10">{ctas}</div>

        <ul className="mt-10 flex flex-wrap gap-2">
          {microBadges.map((b) => (
            <li key={b} className="badge">
              {b}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
