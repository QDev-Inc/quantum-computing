"use client";

import { useLocale } from "@/i18n";
import { TIER_NAME, type PlanState } from "@/lib/billing-plan";
import { ManageBillingButton } from "@/components/pricing/manage-billing-button";
import { pricingPath } from "@/components/pricing/navigate";
import { PlanStatus } from "@/components/pricing/plan-status";

/**
 * What the learner's CURRENT tier card shows instead of a buy button: that this
 * is their plan, its next date, and the way to change or cancel it.
 */
export function ManagePlan({
  plan,
  navigate,
}: {
  plan: PlanState;
  navigate?: (url: string) => void;
}) {
  const { t, locale } = useLocale();
  return (
    <div className="flex flex-col gap-2">
      <span className="inline-flex w-fit items-center rounded-control border border-accent/60 px-4 py-2 text-sm font-medium text-accent-dark">
        {t("pricingUi.currentPlan")}
      </span>
      <PlanStatus plan={plan} />
      <ManageBillingButton
        planName={plan.heldTier ? TIER_NAME[plan.heldTier] : undefined}
        returnTo={pricingPath(locale)}
        navigate={navigate}
      />
    </div>
  );
}
