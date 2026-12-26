"use client";

import { useId, useState } from "react";
import { useLocale } from "@/i18n";
import {
  isAlreadySubscribed,
  openPortal,
  startCheckout,
  type CheckoutLookupKey,
} from "@/lib/billing-client";
import { rememberCheckout } from "@/lib/pending-checkout";
import { TIERS } from "@/lib/pricing";
import type { PaidTierId } from "@/lib/billing-plan";
import { walletSnapshot } from "@/lib/wallet-store";
import { ManageBillingButton } from "@/components/pricing/manage-billing-button";
import { defaultNavigate, pricingPath, routeIfSignedOut } from "@/components/pricing/navigate";
import { useLeaving } from "@/components/pricing/use-leaving";

/** The plan a lookup key buys, or null for a credit pack. */
function planFor(lookupKey: CheckoutLookupKey): PaidTierId | null {
  const id = TIERS.find((tier) => tier.checkoutLookupKey === lookupKey)?.id;
  return id === "plus" || id === "pro" ? id : null;
}

/**
 * Starts a Stripe Checkout for a tier or top-up and sends the browser to the
 * hosted page. A signed-out click routes to sign-up first (you cannot buy
 * without an account — the same account-gate story the rest of the site tells)
 * and names the plan in the way back.
 * `navigate` is injectable so the redirect is testable (jsdom locks
 * window.location); it defaults to a real navigation.
 */
export function CheckoutButton({
  lookupKey,
  label,
  className,
  held = false,
  describedBy,
  navigate = defaultNavigate,
}: {
  lookupKey: CheckoutLookupKey;
  label: string;
  className?: string;
  /** Not usable yet: whether this member already has a plan is still unknown. */
  held?: boolean;
  /** Id of the renewal terms shown with this button. */
  describedBy?: string;
  navigate?: (url: string) => void;
}) {
  const { t, locale } = useLocale();
  const [busy, setBusy] = useLeaving();
  const [error, setError] = useState<"failed" | "subscribed" | null>(null);
  const [openingPortal, setOpeningPortal] = useState(false);
  const heldId = useId();
  const plan = planFor(lookupKey);

  async function go() {
    // Guards double-submit without `disabled`, which would blur the button the
    // buyer just pressed — a disabled control is not focusable — dropping focus
    // to <body> for the whole Checkout Session round trip, with nothing to
    // restore it. On failure the alert asks for a retry the learner would then
    // have to re-tab the page to reach. Same trade challenge.tsx documents.
    if (busy || held) return;
    setBusy(true);
    setError(null);
    setOpeningPortal(false);
    const back = pricingPath(locale, plan);
    try {
      const url = await startCheckout(lookupKey, locale);
      rememberCheckout(plan, walletSnapshot().wallet);
      navigate(url); // leaves the page; no need to reset busy
      return;
    } catch (e) {
      if (routeIfSignedOut(e, navigate, back)) return;
      if (!isAlreadySubscribed(e)) {
        setError("failed");
        setBusy(false);
        return;
      }
    }
    // The server found a subscription this page did not know about, bought in
    // another tab for one. The portal is where it can be changed.
    setOpeningPortal(true);
    try {
      navigate(await openPortal());
    } catch (e) {
      if (routeIfSignedOut(e, navigate, back)) return;
      setOpeningPortal(false);
      setError("subscribed");
      setBusy(false);
    }
  }

  const describedby = [describedBy, held ? heldId : null].filter(Boolean).join(" ");
  return (
    <div>
      <button
        type="button"
        onClick={go}
        // `disabled` only while held, when nobody has pressed it. While busy it
        // is not disabled: see go(). The control stays focusable, and aria-busy
        // carries the state to assistive tech instead.
        disabled={held}
        aria-busy={busy}
        aria-describedby={describedby || undefined}
        className={
          className ??
          // opacity-60 is the repo-wide disabled treatment (auth-form and eleven
          // other controls); this was the only opacity-70 in web/src, and the two
          // pricing CTAs sit inches apart.
          `surface-accent inline-flex items-center rounded-control px-4 py-2 text-sm font-semibold interactive focus-ring ${
            busy || held ? "opacity-60" : ""
          }`
        }
      >
        {busy ? t("pricingUi.starting") : label}
      </button>
      {held && (
        <p id={heldId} className="mt-2 text-xs text-caption">
          {t("pricingUi.checkingPlan")}
        </p>
      )}
      {openingPortal && busy && (
        <p role="status" className="mt-2 text-xs text-(--ink)">
          {t("pricingUi.alreadySubscribedOpening")}
        </p>
      )}
      {error === "failed" && (
        <p role="alert" className="mt-2 text-xs text-danger-dark">
          {t("pricingUi.checkoutFailed")}
        </p>
      )}
      {error === "subscribed" && (
        <div className="mt-2 flex flex-col gap-2">
          <p role="alert" className="text-xs text-(--ink)">
            {t("pricingUi.alreadySubscribed")}
          </p>
          <ManageBillingButton returnTo={pricingPath(locale)} navigate={navigate} />
        </div>
      )}
    </div>
  );
}
