// What the member had when they left for Checkout, kept so the page they come
// back to can tell when the purchase has arrived. The return address says only
// that they paid, and a top-up looks the same before and after without the
// earlier balance to compare. sessionStorage lasts for one tab, which is the
// scope of the round trip.

import type { Wallet } from "@/lib/billing-client";
import type { PaidTierId } from "@/lib/billing-plan";

const KEY = "ql-checkout";

export interface PendingCheckout {
  /** The plan bought, or null for a top-up. */
  tier: PaidTierId | null;
  /** Credits minus debt at the time, or null if the wallet was not known. */
  before: number | null;
}

// A refund debt is paid off before the balance moves, so new credits can leave
// `credits` where it was. The difference always moves.
const net = (w: Wallet) => w.credits - (w.clawbackOwedCredits ?? 0);

export function rememberCheckout(tier: PaidTierId | null, wallet: Wallet | null): void {
  try {
    const pending: PendingCheckout = { tier, before: wallet ? net(wallet) : null };
    window.sessionStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    // Without storage the return page falls back to what the wallet says.
  }
}

/** Read it once and forget it. */
export function takePendingCheckout(): PendingCheckout | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const { tier, before } = JSON.parse(raw) as Record<string, unknown>;
    return {
      tier: tier === "plus" || tier === "pro" ? tier : null,
      before: typeof before === "number" ? before : null,
    };
  } catch {
    return null;
  }
}

/** The plan and the credits that were paid for are both on the wallet. */
export function hasArrived(pending: PendingCheckout | null, wallet: Wallet): boolean {
  if (pending?.tier && wallet.tier !== pending.tier) return false;
  if (pending && pending.before !== null) return net(wallet) > pending.before;
  // Nothing to compare with: a paid plan with credits on it is the best sign.
  return wallet.tier !== "free" && wallet.credits > 0;
}
