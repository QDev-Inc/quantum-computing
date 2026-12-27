"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import type { PaidTierId } from "@/lib/billing-plan";
import { PLAN_PARAM } from "@/components/pricing/navigate";

/** The id of a tier card's heading, which is where focus goes on return. */
export function planHeadingId(tier: string): string {
  return `plan-${tier}`;
}

/**
 * The plan a visitor picked before they had to sign in, from ?plan= on the way
 * back. Its card's heading takes focus, so the page opens at that plan and a
 * screen reader starts there. Nothing is bought: the buy button still has to
 * be pressed.
 *
 * Read after hydration, for the reasons checkout-return-notice.tsx gives for its
 * own parameter, and removed from the address once the visitor is signed in, so a
 * reload does not move focus again. Not before: whichever way in they press takes
 * them back to the address as it stands.
 */
export function useChosenPlan(enabled: boolean): PaidTierId | null {
  const [chosen, setChosen] = useState<PaidTierId | null>(null);
  const read = useRef(false);
  const signedIn = useAuth().status === "authenticated";

  useEffect(() => {
    if (!enabled || read.current) return;
    read.current = true;
    const plan = new URLSearchParams(window.location.search).get(PLAN_PARAM);
    if (plan !== "plus" && plan !== "pro") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChosen(plan);
  }, [enabled]);

  useEffect(() => {
    if (!chosen || !signedIn) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(PLAN_PARAM);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
  }, [chosen, signedIn]);

  useEffect(() => {
    if (chosen) document.getElementById(planHeadingId(chosen))?.focus();
  }, [chosen]);

  return chosen;
}
