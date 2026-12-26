"use client";

import BlochSphere3D from "./bloch-sphere-3d-lazy";
import {
  ErrorCard as SharedErrorCard,
  EyebrowLabel,
  WidgetCard,
} from "./widget-ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { clamp } from "./math";
import {
  parseScrolly,
  interpolateState,
  stateForBeat,
  activeBeatIndex,
  type Beat,
} from "./scrolly";
import { BlochDial, BlochVectorSR } from "./bloch-dial";
import { usePrefersReducedMotion, useWebGL } from "./use-display-caps";
import { useLocale } from "@/i18n";

/**
 * A scroll-driven explorable rendered from a ```qscrolly fenced block. A sticky
 * Bloch sphere stays pinned while captioned "beats" scroll past; the state vector
 * morphs continuously with scroll position (interpolated by scrolly.ts), so a
 * concept unfolds as the reader reads — the Ciechanowski/Distill pattern.
 *
 * Progressive enhancement: when motion is allowed and WebGL is present, the 3D
 * sphere is scroll-linked. Otherwise (reduced motion, no WebGL, or the server
 * prerender) it degrades to a static, stacked list of beats — each a caption
 * beside a 2D Bloch dial — with no sticky behavior and no scroll coupling. The
 * caps hooks return false on the server, so the static export ships the fallback
 * and upgrades after hydration, exactly like the 3D scrubber.
 */

function ErrorCard({ message }: { message?: string }) {
  return <SharedErrorCard label="scrolly" className="my-8" message={message} />;
}

/** Static, accessible fallback: every beat shown at once. */
function StaticBeats({ beats }: { beats: Beat[] }) {
  const { t } = useLocale();
  return (
    <WidgetCard eyebrow={t("widgets.scrolly.eyebrow")} className="my-8">
      <ol className="list-none m-0 p-0 divide-y divide-(--bd)">
        {beats.map((beat, i) => (
          <li key={i} className="flex items-center gap-4 px-4 sm:px-5 py-4">
            <div className="shrink-0">
              <BlochDial state={stateForBeat(beat)} />
            </div>
            <p className="text-[0.95rem] leading-relaxed text-caption">
              {beat.caption}
            </p>
          </li>
        ))}
      </ol>
    </WidgetCard>
  );
}

/** The scroll-linked explorable: sticky sphere + caption driven by scroll depth. */
function Explorable({ beats }: { beats: Beat[] }) {
  const { t } = useLocale();
  const sectionRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  // Set once the reader steps with Previous or Next. From then on scrolling
  // does not move the beat while the walkthrough is on screen: loading another
  // activity above it, or a PageDown to read, would otherwise jump the step
  // the reader chose (an agent saw "Next beat" disabled at 4 / 4 after
  // loading activities). It clears once the walkthrough leaves the viewport.
  const stepped = useRef(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (stepped.current) {
        if (rect.bottom > 0 && rect.top < window.innerHeight) return;
        stepped.current = false;
      }
      const span = rect.height - window.innerHeight;
      // Progress 0 when the section top reaches the viewport top; 1 when its
      // bottom reaches the viewport bottom. Linked to native scroll only.
      setProgress(span > 0 ? clamp(-rect.top / span, 0, 1) : 0);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const state = useMemo(() => interpolateState(beats, progress), [beats, progress]);
  const active = activeBeatIndex(beats, progress);

  // Beat i sits at progress i / (n - 1): scroll there, and the scroll
  // listener above brings the sphere and the caption along.
  const goTo = (i: number) => {
    const el = sectionRef.current;
    if (!el || beats.length < 2) return;
    stepped.current = true;
    const rect = el.getBoundingClientRect();
    const span = rect.height - window.innerHeight;
    const top = window.scrollY + rect.top + Math.max(0, span) * (i / (beats.length - 1));
    window.scrollTo({ top: Math.ceil(top), behavior: "auto" });
    // Set at once too, for a page that cannot scroll that far.
    setProgress(i / (beats.length - 1));
  };

  return (
    <div
      ref={sectionRef}
      // Named like the static fallback's card, so an agent finds the
      // walkthrough, its beat status and its Previous/Next by one name.
      role="group"
      aria-label={t("widgets.scrolly.eyebrow")}
      className="not-prose relative my-10"
      style={{ height: `${beats.length * 85}vh` }}
    >
      {/* Pinned below everything already pinned: the site header and the
          chapter's own heading, whose height the chapter publishes. A fixed
          offset hid |0⟩ and the arrow's tip behind them. Tight on a phone, so
          sphere, caption and buttons fit under the two at once. */}
      <div className="sticky top-[calc(var(--site-nav-h)+var(--chapter-head-h,0px))] flex flex-col items-center gap-2 pt-1 sm:flex-row sm:gap-10 sm:pt-4">
        <div className="shrink-0">
          <BlochSphere3D state={state} />
          {/* the 3D canvas is aria-hidden; keep the vector readout AT-visible
              (and outside the aria-live beat column) */}
          <BlochVectorSR state={state} />
        </div>
        <div className="min-w-0 flex-1">
          {/* The explorable weight (font-medium), matching the WidgetCard
              eyebrows of every sibling widget on the same lesson page — the
              hand-rolled copies this replaced had drifted to font-semibold.
              The beat number is the live region; the captions are a list. */}
          <div role="status" aria-live="polite">
            <EyebrowLabel className="block mb-2">
              {t("widgets.scrolly.beat", { n: active + 1, total: beats.length })}
            </EyebrowLabel>
          </div>
          {/* Every caption is in the accessibility tree, in order, with the
              one on screen marked as the current step. Only that one is
              shown; the rest are sr-only, never aria-hidden. */}
          <ol className="m-0 min-h-24 list-none p-0">
            {beats.map((beat, i) => (
              <li
                key={i}
                aria-current={i === active ? "step" : undefined}
                className={i === active ? "text-lg leading-relaxed text-(--ink)" : "sr-only"}
              >
                {beat.caption}
              </li>
            ))}
          </ol>
          {/* Moving between beats without scrolling by hand: each button
              scrolls the page to that beat's position, so the sphere follows. */}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={active === 0}
              onClick={() => goTo(active - 1)}
              className="rounded-control border border-(--bd) px-2.5 py-1 text-xs font-medium text-caption hover:text-(--ink) interactive focus-ring disabled:opacity-50"
            >
              {t("widgets.scrolly.previous")}
            </button>
            <button
              type="button"
              disabled={active === beats.length - 1}
              onClick={() => goTo(active + 1)}
              className="rounded-control border border-(--bd) px-2.5 py-1 text-xs font-medium text-caption hover:text-(--ink) interactive focus-ring disabled:opacity-50"
            >
              {t("widgets.scrolly.next")}
            </button>
          </div>
          {/* progress rail */}
          <div className="mt-4 h-0.5 w-full max-w-xs overflow-hidden bg-(--track)">
            <div
              className="h-full bar-fill"
              style={{ width: `${(progress * 100).toFixed(1)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ScrollySection({ source }: { source: string }) {
  const parsed = useMemo(() => parseScrolly(source), [source]);
  const reduced = usePrefersReducedMotion();
  const webgl = useWebGL();

  if (!parsed.spec) return <ErrorCard message={parsed.error} />;

  const beats = parsed.spec.beats;
  if (reduced || !webgl) return <StaticBeats beats={beats} />;
  return <Explorable beats={beats} />;
}
