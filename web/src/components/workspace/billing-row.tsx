"use client";

import { useLocale, localeCode } from "@/i18n";
import { LocaleLink } from "@/components/locale-link";
import { BillingUnavailable } from "@/components/pricing/billing-unavailable";
import { ManageBillingButton } from "@/components/pricing/manage-billing-button";
import { PlanStatus } from "@/components/pricing/plan-status";
import { useWallet } from "@/components/pricing/use-wallet";
import { TIER_NAME, planState } from "@/lib/billing-plan";
import { isSalesOpen } from "@/lib/live-features";
import { formatCreditNumber, roundCredits } from "@/lib/pricing";
import { BILLING_SECTION_ID } from "@/lib/account-ids";

const RETURN_TO = "/workspace";
const HEADING_ID = "ws-billing-h";

/**
 * The Console's "Plan and billing" row: the plan, the balance, the next date,
 * and the way into the billing portal. It shows for anyone signed in once
 * billing is configured, on sale or not, and it is where a member finds
 * invoices after a plan has ended. Renders nothing otherwise.
 */
export function BillingRow({ className }: { className: string }) {
  const { t, locale } = useLocale();
  const { status, wallet, refetch } = useWallet();
  if (status === "unconfigured" || status === "signed-out") return null;

  const credits = (n: number) =>
    t(
      "pricingUi.creditsCount",
      { n: formatCreditNumber(n, localeCode(locale)) },
      roundCredits(n),
    );
  const plan = wallet && planState(wallet);
  const planName = plan?.heldTier ? TIER_NAME[plan.heldTier] : undefined;
  const owed = wallet?.clawbackOwedCredits ?? 0;

  return (
    <section
      id={BILLING_SECTION_ID}
      aria-labelledby={HEADING_ID}
      className={`flex scroll-mt-24 flex-col gap-3 ${className}`}
    >
      <h3 id={HEADING_ID} tabIndex={-1} className="w-fit rounded text-sm font-semibold text-(--ink) focus-ring">
        {t("pricingUi.planAndBilling")}
      </h3>
      {status === "loading" && (
        <p role="status" className="text-sm text-caption">
          {t("pricingUi.checkingPlan")}
        </p>
      )}
      {status === "error" && (
        <BillingUnavailable refetch={refetch} returnTo={RETURN_TO} headingId={HEADING_ID} />
      )}
      {wallet && plan && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-caption">{t("pricingUi.planLabel")}</dt>
            <dd className="text-(--ink)">{planName ?? t("pricingUi.free")}</dd>
            <dt className="text-caption">{t("pricingUi.balanceLabel")}</dt>
            <dd className="font-mono text-(--ink) tabular-nums">{credits(wallet.credits)}</dd>
          </dl>
          <PlanStatus plan={plan} />
          {owed > 0 && (
            <p className="rounded-control border border-dashed border-(--border-strong) px-3 py-2 text-sm text-(--text-primary)">
              <span className="font-semibold">{t("pricingUi.spendPaused")}.</span>{" "}
              {t("pricingUi.spendPausedDetail", { owed: credits(owed) })}
            </p>
          )}
          {plan.canManageBilling && (
            <ManageBillingButton planName={planName} returnTo={RETURN_TO} />
          )}
          {!plan.live && isSalesOpen() && (
            <LocaleLink
              href="/pricing"
              className="w-fit rounded text-sm font-medium text-accent-dark hover:underline underline-offset-4 focus-ring"
            >
              {t("pricingUi.seePlans")}
            </LocaleLink>
          )}
        </>
      )}
    </section>
  );
}
