"use client";

import { useSyncExternalStore } from "react";

/**
 * The theme's ink (the design system's --text-primary) as a colour string, for
 * consumers that cannot read a CSS variable themselves: three.js materials.
 *
 * Ink is near-black in light and near-white in dark, and a WebGL scene does
 * not remount on a theme toggle, so this is an external store: the theme
 * attributes on <html> are the signal, and a MutationObserver on them is the
 * thing to subscribe to. getSnapshot runs on every render of every consumer,
 * so the read is cached and dropped only when the theme changes.
 */

// The light theme's ink, the design system's satin. Used on the server and
// wherever the stylesheet cannot be read.
const INK_FALLBACK = "#0F1013";

let cache: string | null = null;

function read(): string {
  try {
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue("--text-primary")
      .trim();
    return v || INK_FALLBACK;
  } catch {
    return INK_FALLBACK;
  }
}

function getSnapshot(): string {
  if (cache === null) cache = read();
  return cache;
}

function getServerSnapshot(): string {
  return INK_FALLBACK;
}

function subscribe(onChange: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(() => {
    cache = null;
    onChange();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });
  return () => observer.disconnect();
}

export function useThemeInk(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
