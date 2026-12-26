"use client";

import { useState } from "react";
import { useLocale } from "@/i18n";
import { openPortal } from "@/lib/billing-client";
import { defaultNavigate, routeIfSignedOut } from "@/components/pricing/navigate";
import { useLeaving } from "@/components/pricing/use-leaving";

/**
 * Opens Stripe's billing portal: cancel a plan, change the card, read invoices.
 * It is the only way to cancel on this site, so it depends on nothing but the
 * billing backend and a signed-in member. It stays when the store is closed and
 * when the wallet did not load.
 */
export function ManageBillingButton({
  planName,
  returnTo,
  navigate = defaultNavigate,
}: {
  /** Added to the button's accessible name when the plan is known. */
  planName?: string;
  /** Where to come back to if the session has ended and sign-in is needed. */
  returnTo: string;
  navigate?: (url: string) => void;
}) {
  const { t } = useLocale();
  const [busy, setBusy] = useLeaving();
  const [error, setError] = useState(false);

  async function go() {
    // Same trade as the purchase controls: guard the double-submit in code, not
    // with `disabled`, so the control the learner just pressed stays focusable.
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      navigate(await openPortal()); // leaves the page
    } catch (e) {
      if (routeIfSignedOut(e, navigate, returnTo)) return;
      setError(true);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={go}
        aria-busy={busy}
        aria-label={
          planName && !busy ? t("pricingUi.managePlanNamed", { name: planName }) : undefined
        }
        className={`inline-flex w-fit items-center rounded-control border border-(--bd) px-4 py-2 text-sm font-medium text-(--ink) interactive focus-ring ${
          busy ? "opacity-60" : ""
        }`}
      >
        {busy ? t("pricingUi.starting") : t("pricingUi.managePlan")}
      </button>
      {error && (
        <p role="alert" className="text-xs text-danger-dark">
          {t("pricingUi.portalFailed")}
        </p>
      )}
    </div>
  );
}
