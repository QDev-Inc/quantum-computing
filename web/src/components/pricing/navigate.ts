import type { Locale } from "@/i18n/types";
import { localizePath } from "@/i18n/routes";
import { BillingAuthError } from "@/lib/billing-client";
import type { PaidTierId } from "@/lib/billing-plan";

/**
 * Navigation shared by the page's purchase controls.
 *
 * CheckoutButton and TopUp each carried a byte-identical `defaultNavigate` and
 * the same signed-out redirect branch. They are the only two `window.location.assign`
 * sites in web/src and they must agree: one of them silently drifting to a
 * different sign-up route would send half the buyers somewhere else.
 */

/** Names the chosen plan on the way back from sign-up: /pricing?plan=plus. */
export const PLAN_PARAM = "plan";

/** The pricing page in the reader's language, with a plan picked if given. */
export function pricingPath(locale: Locale, plan?: PaidTierId | null): string {
  return localizePath(plan ? `/pricing?${PLAN_PARAM}=${plan}` : "/pricing", locale);
}

/**
 * Where a signed-out click goes: you cannot buy without an account. `next` is a
 * path on this site to come back to; the sign-in page checks it again.
 */
export function signupPath(next: string): string {
  return `/login?mode=signup&next=${encodeURIComponent(next)}`;
}

/**
 * A real navigation. Every consumer takes `navigate` as an injectable prop
 * defaulting to this, because jsdom locks window.location and the redirect is
 * the thing worth asserting.
 */
export function defaultNavigate(url: string) {
  window.location.assign(url);
}

/**
 * Handle the signed-out case: route to sign-up and report that the rejection is
 * dealt with, so the caller's catch can fall through to real error handling.
 * Returns false for anything else, untouched.
 */
export function routeIfSignedOut(
  e: unknown,
  navigate: (url: string) => void,
  next: string,
): boolean {
  if (e instanceof BillingAuthError) {
    navigate(signupPath(next));
    return true;
  }
  return false;
}
