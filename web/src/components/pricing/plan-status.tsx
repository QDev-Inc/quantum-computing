"use client";

import { useLocale, localeCode } from "@/i18n";
import type { PlanState } from "@/lib/billing-plan";

/**
 * The plan's next date, and a notice when a payment failed or the plan is
 * paused. Plain text in every case. The notice wears the dashed outline that
 * marks caution, under a heading that says which it is. Renders nothing when
 * the backend sent no date and there is nothing to warn about.
 */
export function PlanStatus({ plan }: { plan: PlanState }) {
  const { t, locale } = useLocale();
  const date = (unixSeconds: number) =>
    new Intl.DateTimeFormat(localeCode(locale), { dateStyle: "long" }).format(
      new Date(unixSeconds * 1000),
    );
  const notice = plan.paymentFailed ? "paymentFailed" : plan.paused ? "planPaused" : null;

  return (
    <>
      {notice && (
        <p className="rounded-control border border-dashed border-(--border-strong) px-3 py-2 text-sm text-(--text-primary)">
          <span className="font-semibold">{t(`pricingUi.${notice}`)}</span>{" "}
          {t(`pricingUi.${notice}Body`)}
        </p>
      )}
      {plan.endsAt !== null && (
        <p className="text-sm text-(--ink)">
          {t("pricingUi.endsOn", { date: date(plan.endsAt) })}
        </p>
      )}
      {plan.renewsAt !== null && (
        <p className="text-sm text-(--ink)">
          {t("pricingUi.renewsOn", { date: date(plan.renewsAt) })}
        </p>
      )}
    </>
  );
}
