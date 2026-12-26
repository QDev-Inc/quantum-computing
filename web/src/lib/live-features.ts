// Which optional backends this build was given. Public copy that describes a
// feature reads its switch here, so a page only claims what the deployed site
// can do (CLAUDE.md, monetization rule 13). Each check reads process.env at
// CALL time, so tests can set and clear a value per case, like auth-config.ts.
// The property names are written out in full because Next.js inlines a
// NEXT_PUBLIC_* value only where the code names it literally.
//
// Accounts have their own switch: isAuthConfigured() in auth-config.ts.

import { isAuthConfigured } from "@/lib/auth-config";
import { isBillingConfigured } from "@/lib/billing-client";

/** The lesson tutor ("Ask the margin") answers questions. */
export function isTutorConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_TUTOR_URL);
}

/** Signed-in progress follows the learner across devices. */
export function isSyncConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SYNC_URL);
}

/** The feedback form at the foot of each lesson has somewhere to send answers. */
export function isFeedbackConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_FEEDBACK_URL);
}

/**
 * Plans and top-ups can be bought. Separate from isBillingConfigured() so that
 * closing the store hides only what sells: a member keeps the wallet and the
 * Manage billing button, which is how a plan is cancelled. Off unless the value
 * is exactly "1".
 */
export function isSalesOpen(): boolean {
  return process.env.NEXT_PUBLIC_SALES_OPEN === "1" && isBillingConfigured();
}

/**
 * A tier card's bullet keys (TIERS[].featureKeys in lib/pricing.ts) as this
 * build can honour them. Progress is "synced across devices" only when accounts
 * and sync are both configured, and "kept in your browser" otherwise; the tutor
 * bullet appears only when the tutor answers questions.
 */
export function liveFeatureKeys(keys: readonly string[]): string[] {
  const synced = isAuthConfigured() && isSyncConfigured();
  const tutor = isTutorConfigured();
  return keys.flatMap((key) => {
    if (key === "pricingUi.freeF3" && !synced) return ["pricingUi.freeF3Local"];
    if (key === "pricingUi.freeF4" && !tutor) return [];
    return [key];
  });
}
