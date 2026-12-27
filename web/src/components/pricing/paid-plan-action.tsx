"use client";

import { useId, type ReactNode } from "react";
import { useLocale } from "@/i18n";
import { TIER_NAME, type PlanState } from "@/lib/billing-plan";
import type { Tier } from "@/lib/pricing";
import { CheckoutButton } from "@/components/pricing/checkout-button";
import { ManagePlan } from "@/components/pricing/manage-plan";
import { RenewalTerms } from "@/components/pricing/renewal-terms";
import type { WalletStatus } from "@/components/pricing/use-wallet";

/**
 * What a paid tier's card offers this visitor. Someone who already has a
 * subscription is never shown a second one: their own card manages it, and the
 * other explains how to change. The server refuses a second one as well, but
 * nobody should find that out by pressing Get Pro.
 */
export function PaidPlanAction({
  tier,
  walletStatus,
  plan,
  salesOpen,
  chosen,
  notOnSale,
}: {
  tier: Tier;
  walletStatus: WalletStatus;
  /** Null until the wallet is ready, and for a visitor who is signed out. */
  plan: PlanState | null;
  salesOpen: boolean;
  /** This is the plan the visitor picked before signing in. */
  chosen: boolean;
  /** The card's text while the store is closed. */
  notOnSale: ReactNode;
}) {
  const { t } = useLocale();
  const termsId = useId();

  if (plan && plan.heldTier === tier.id) return <ManagePlan plan={plan} />;
  if (plan?.live) {
    return (
      <p className="text-sm text-(--ink)">
        {!salesOpen
          ? t("pricingUi.planNotOnSale")
          : plan.heldTier
            ? t("pricingUi.changePlan", { current: TIER_NAME[plan.heldTier], next: tier.name })
            : t("pricingUi.settleFirst", { next: tier.name })}
      </p>
    );
  }
  if (!salesOpen || !tier.checkoutLookupKey) return notOnSale;
  if (walletStatus === "error") {
    return <p className="text-sm text-(--ink)">{t("pricingUi.buyingPaused")}</p>;
  }
  return (
    <>
      {chosen && (
        <p className="mb-3 text-sm font-medium text-(--ink)">{t("pricingUi.planYouChose")}</p>
      )}
      <RenewalTerms id={termsId} priceUsd={tier.priceUsdPerMonth} />
      <CheckoutButton
        lookupKey={tier.checkoutLookupKey}
        label={t("pricingUi.getTier", { name: tier.name })}
        held={walletStatus === "loading"}
        describedBy={termsId}
      />
    </>
  );
}
