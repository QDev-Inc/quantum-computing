"use client";

import { useEffect, useState } from "react";

/**
 * The busy flag of a button that sends the browser to Stripe. It stays on after
 * the navigation starts, and the browser may bring the same page back when the
 * reader presses Back, so it is cleared then. Without that the button came back
 * reading "Starting…" and ignoring every press.
 */
export function useLeaving(): [boolean, (leaving: boolean) => void] {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);
  return [leaving, setLeaving];
}
