"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { ManageBillingButton } from "@/components/pricing/manage-billing-button";
import type { WalletState } from "@/components/pricing/use-wallet";

/**
 * A signed-in member whose wallet did not load. They may be paying for a plan,
 * so the way to cancel it stays in reach while the balance is missing.
 */
export function BillingUnavailable({
  refetch,
  returnTo,
  headingId,
}: {
  refetch: WalletState["refetch"];
  returnTo: string;
  /** The heading over this block. It must stay on the page and be focusable. */
  headingId: string;
}) {
  const { t } = useLocale();
  const [checking, setChecking] = useState(false);
  const again = useRef<HTMLButtonElement>(null);

  // Once the wallet loads, the caller replaces this block, and the button that
  // was pressed goes with it. Without this, focus falls back to the top of the
  // page. It runs as the block is removed, while the button still has focus.
  useLayoutEffect(() => {
    const button = again.current;
    return () => {
      if (button && button === document.activeElement) document.getElementById(headingId)?.focus();
    };
  }, [headingId]);

  async function checkAgain() {
    if (checking) return;
    setChecking(true);
    // On success the caller replaces this block with the plan.
    await refetch();
    setChecking(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm text-(--ink)">
        <span className="font-semibold">{t("pricingUi.balanceUnavailable")}</span>{" "}
        {t("pricingUi.balanceUnavailableBody")}
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <ManageBillingButton returnTo={returnTo} />
        <button
          ref={again}
          type="button"
          onClick={() => void checkAgain()}
          aria-busy={checking}
          className="inline-flex items-center rounded-control border border-(--bd) px-4 py-2 text-sm font-medium text-(--ink) interactive focus-ring"
        >
          {t(checking ? "pricingUi.checkingBalance" : "pricingUi.checkBalanceAgain")}
        </button>
      </div>
    </div>
  );
}
