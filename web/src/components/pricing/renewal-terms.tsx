"use client";

import { useLocale } from "@/i18n";
import { formatUsdWhole } from "@/lib/pricing";
import { TERMS_URL } from "@/lib/site";

/**
 * The price, that it renews, and how to stop it, beside every subscribe button
 * and before the buyer reaches Stripe. The link appears once the terms page
 * exists (TERMS_URL).
 */
export function RenewalTerms({ id, priceUsd }: { id: string; priceUsd: number }) {
  const { t } = useLocale();
  return (
    <div className="mb-3 text-xs text-(--ink)">
      <p id={id}>{t("pricingUi.renewalTerms", { price: formatUsdWhole(priceUsd) })}</p>
      {TERMS_URL && (
        <a href={TERMS_URL} className="mt-1 inline-block text-action focus-ring">
          {t("pricingUi.readTerms")}
        </a>
      )}
    </div>
  );
}
