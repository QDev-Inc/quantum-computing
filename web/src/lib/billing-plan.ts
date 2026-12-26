// What a wallet says about the member's plan, worked out in one place. The
// pricing page and the workspace both show a plan, and they must agree on who
// may buy, what date to print and when to say a payment failed.

import type { Wallet } from "@/lib/billing-client";

export type PaidTierId = "plus" | "pro";

/**
 * Stripe statuses under which the member has a plan. The server refuses a
 * second subscription in every one of them (409 already_subscribed).
 *
 * "incomplete" is left out: the first payment was declined, so there is no plan.
 * The buy buttons stay, and the server gives back the page that can still be
 * paid or opens a new one. Where it cannot, it answers 409 as for the others.
 */
const LIVE_STATUSES = new Set(["active", "trialing", "past_due", "unpaid", "paused"]);
const PAYMENT_FAILED_STATUSES = new Set(["past_due", "unpaid"]);

export interface PlanState {
  /** The paid tier this account has now, or null on Free. */
  heldTier: PaidTierId | null;
  /**
   * A subscription exists, so no other plan may be offered. It can be true
   * with no heldTier: an unpaid subscription loses its tier before it ends.
   */
  live: boolean;
  paymentFailed: boolean;
  paused: boolean;
  /** Unix seconds. At most one of these two is set. */
  renewsAt: number | null;
  endsAt: number | null;
  /** The billing portal has something to show, during a plan or after it. */
  canManageBilling: boolean;
}

export function planState(wallet: Wallet, now: number = Date.now()): PlanState {
  const status = wallet.subscriptionStatus;
  const heldTier = wallet.tier === "free" ? null : wallet.tier;
  const live = heldTier !== null || (status !== null && LIVE_STATUSES.has(status));
  const paymentFailed = status !== null && PAYMENT_FAILED_STATUSES.has(status);
  const paused = status === "paused";
  // A date already behind us means the backend has not heard about the next
  // period yet. "Renews on" yesterday is wrong, so say nothing until it does.
  const end = wallet.currentPeriodEnd ?? null;
  const upcoming = live && end !== null && end * 1000 > now ? end : null;
  const cancelling = wallet.cancelAtPeriodEnd === true;
  return {
    heldTier,
    live,
    paymentFailed,
    paused,
    renewsAt: cancelling || paymentFailed || paused ? null : upcoming,
    endsAt: cancelling ? upcoming : null,
    // A subscription status of any kind, "canceled" included, means Stripe has
    // a customer with invoices to look up.
    canManageBilling: wallet.hasBillingAccount === true || live || status !== null,
  };
}

/** Product names, the same in both languages. */
export const TIER_NAME: Record<PaidTierId, string> = { plus: "Plus", pro: "Pro" };
