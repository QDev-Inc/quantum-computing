import type { Locale } from "@/i18n/types";
import { localizePath } from "@/i18n/routes";
import { BillingAuthError } from "@/lib/billing-client";
import type { PaidTierId } from "@/lib/billing-plan";
import { loginPath } from "@/lib/login-path";

/**
 * Navigation shared by the page's purchase controls.
 *
 * CheckoutButton and TopUp each carried a byte-identical `defaultNavigate` and
 * the same signed-out redirect branch. They are the only two `window.location.assign`
 * sites in web/src and they must agree: one of them silently drifting to a
 * different sign-in route would send half the buyers somewhere else.
 */

/** Names the chosen plan on the way back from signing in: /pricing?plan=plus. */
export const PLAN_PARAM = "plan";

/** The pricing page in the reader's language, with a plan picked if given. */
export function pricingPath(locale: Locale, plan?: PaidTierId | null): string {
  return localizePath(plan ? `/pricing?${PLAN_PARAM}=${plan}` : "/pricing", locale);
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
 * Handle the signed-out case: route to sign-in, with `next` as the path on this
 * site to come back to (you cannot buy without an account), and report that the rejection is
 * dealt with, so the caller's catch can fall through to real error handling.
 * Returns false for anything else, untouched.
 */
export function routeIfSignedOut(
  e: unknown,
  navigate: (url: string) => void,
  next: string,
): boolean {
  if (e instanceof BillingAuthError) {
    navigate(loginPath(next));
    return true;
  }
  return false;
}
