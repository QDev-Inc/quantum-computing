"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { usePrefersReducedMotion, useWebGL } from "@/components/quantum/use-display-caps";
import { useThemeInk } from "@/hooks/use-theme-ink";
import { useLocale } from "@/i18n";
import type { SceneKind } from "./scenes";

/**
 * The frame round one of the welcome page's 3D figures, and everything about
 * the figure that is not drawing it.
 *
 * - A still of the figure (a poster rendered from the scene itself) is in the
 *   markup, so there is something to see before three.js loads, without
 *   script, and where WebGL is missing. The poster is ink on transparency, so
 *   the dark theme shows it inverted.
 * - three.js loads only when the frame nears the viewport, and the figure
 *   turns only while it is on screen.
 * - The turn is ambient motion that starts by itself, so the reader can pause
 *   it (WCAG 2.2.2), as on quantumdev.io's own turning mark. One control
 *   pauses both figures. Under reduced motion the figure never turns and the
 *   control is not shown.
 *
 * The figure is one image to assistive technology, named by `label`.
 */

const WelcomeScene = dynamic(() => import("./scenes"), { ssr: false, loading: () => null });

const POSTER: Record<SceneKind, string> = {
  fridge: "/welcome/fridge.webp",
  bloch: "/welcome/bloch.webp",
};

// One pause switch for every figure on the page, held outside React so two
// frames stay in step without a provider.
let paused = false;
const listeners = new Set<() => void>();
function subscribePaused(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
function getPaused(): boolean {
  return paused;
}
function serverPaused(): boolean {
  return false;
}
function togglePaused(): void {
  paused = !paused;
  listeners.forEach((l) => l());
}

/** A scene that cannot start (a lost or refused WebGL context) leaves the poster. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function SceneFrame({ kind, label }: { kind: SceneKind; label: string }) {
  const { t } = useLocale();
  const { resolvedTheme } = useTheme();
  const ink = useThemeInk();
  const webgl = useWebGL();
  const reduced = usePrefersReducedMotion();
  const isPaused = useSyncExternalStore(subscribePaused, getPaused, serverPaused);

  const frameRef = useRef<HTMLDivElement>(null);
  // Without IntersectionObserver there is nothing to wait for: mount at once.
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  const [inView, setInView] = useState(() => typeof IntersectionObserver === "undefined");
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Two margins on one element: load the scene a little before it arrives,
    // turn it only while some of it shows.
    const approach = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          approach.disconnect();
        }
      },
      { rootMargin: "400px 0px" }
    );
    const visible = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    approach.observe(el);
    visible.observe(el);
    return () => {
      approach.disconnect();
      visible.disconnect();
    };
  }, []);

  const live = webgl && near;

  return (
    <div className="relative">
      <div
        ref={frameRef}
        role="img"
        aria-label={label}
        // Hooks for scripts/scenes/render-posters.mjs, which waits for the
        // scene to draw before taking the still.
        data-scene={kind}
        data-drawn={drawn}
        className="relative aspect-[3/2] overflow-hidden rounded-card border border-(--border-default)"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- static export has no image optimizer; the poster is pre-sized */}
        <img
          src={POSTER[kind]}
          alt=""
          width={1196}
          height={793}
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 h-full w-full dark:invert ${drawn ? "invisible" : ""}`}
        />
        {live && (
          <div className="absolute inset-0" aria-hidden="true">
            <SceneBoundary>
              <WelcomeScene
                kind={kind}
                ink={ink}
                dark={resolvedTheme === "dark"}
                active={inView && !isPaused && !reduced}
                onDrawn={() => setDrawn(true)}
              />
            </SceneBoundary>
          </div>
        )}
      </div>
      {live && !reduced && (
        <button
          type="button"
          onClick={togglePaused}
          className="absolute right-3 bottom-3 rounded-xs px-1.5 py-1 font-mono text-xs text-(--text-secondary) hover:text-(--text-primary) interactive focus-ring"
        >
          {isPaused ? t("home.sceneMotionPlay") : t("home.sceneMotionPause")}
        </button>
      )}
    </div>
  );
}
