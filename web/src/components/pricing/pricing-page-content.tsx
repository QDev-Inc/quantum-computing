"use client";

import { useId } from "react";
import Link from "next/link";
import { isAuthConfigured } from "@/lib/auth-config";
import { isSalesOpen, isTutorMetered, liveFeatureKeys } from "@/lib/live-features";
import {
  CREDIT_USD,
  TIERS,
  type Tier,
  TUTOR_RATES,
  HARDWARE_RATES,
  SIMULATOR_RATES,
  TASK_FEE_CREDITS,
  TOPUP_MIN_USD,
  TOPUP_MAX_USD,
  PRICES_AS_OF,
  jobCredits,
  creditsToUsd,
  formatCreditNumber,
  roundCredits,
  formatUsd,
  formatUsdWhole,
} from "@/lib/pricing";
import { isBillingConfigured } from "@/lib/billing-client";
import { TRIAL_QUESTIONS } from "@/lib/tutor";
import { planModels, trialModel } from "@/lib/tutor-plans";
import { CostEstimator } from "@/components/pricing/cost-estimator";
import { planState } from "@/lib/billing-plan";
import { BillingUnavailable } from "@/components/pricing/billing-unavailable";
import { CheckoutReturnNotice } from "@/components/pricing/checkout-return-notice";
import { ManageBillingButton } from "@/components/pricing/manage-billing-button";
import { pricingPath } from "@/components/pricing/navigate";
import { PaidPlanAction } from "@/components/pricing/paid-plan-action";
import { PlanStatus } from "@/components/pricing/plan-status";
import { planHeadingId, useChosenPlan } from "@/components/pricing/use-chosen-plan";
import { WalletBadge } from "@/components/pricing/wallet-badge";
import { useWallet } from "@/components/pricing/use-wallet";
import { TopUp } from "@/components/pricing/top-up";
import { useLocale, type TFunction } from "@/i18n";
import { localeCode } from "@/i18n";

/**
 * Resolve a tier's copy from the keys the tier itself carries. The keys used to be
 * rebuilt here from the tier id with a hardcoded five-bullet range, which silently
 * required every tier to have exactly five features and let lib/pricing.ts's own
 * feature strings drift out of sight. Reading Tier.featureKeys means the card renders
 * exactly what the data says, at whatever length the data says.
 *
 * Every bullet is resolved WITH the tier's figures, so a bullet that mentions the
 * grant interpolates it instead of restating it. plusF1 and proF1 spelled the grant
 * into i18n copy in both locales ("1,900 credits every month"), beside the grant line
 * the card renders from TIERS — two sources for one number, on the point of sale,
 * which is precisely the rule 13 failure this project has already shipped once.
 *
 * `bonus` is the grant's value over its own sticker price, both of which are
 * published on this page; it discloses nothing about what anything costs to serve.
 */
function tierCopy(
  t: TFunction,
  tier: Tier,
  credits: (n: number) => string,
  loc: string,
) {
  const values = {
    trial: TRIAL_QUESTIONS,
    models: planModels(tier.id, loc),
    credits: credits(tier.monthlyCredits),
    bonus:
      tier.priceUsdPerMonth > 0
        ? Math.round(
            ((tier.monthlyCredits * CREDIT_USD) / tier.priceUsdPerMonth - 1) * 100,
          )
        : 0,
  };
  return {
    tagline: t(tier.taglineKey),
    footnote: t(
      tier.id === "pro" && isTutorMetered() ? "pricingUi.proFootnoteMetered" : tier.footnoteKey,
    ),
    features: liveFeatureKeys(tier.featureKeys).map((key) => t(key, values)),
  };
}

function SignupCta({
  size = "base",
  t,
}: {
  size?: "base" | "sm";
  t: TFunction;
}) {
  const configured = isAuthConfigured();
  const pad = size === "base" ? "px-6 py-3 text-base" : "px-4 py-2 text-sm";
  return configured ? (
    <Link
      href="/login?mode=signup"
      className={`surface-accent inline-flex items-center rounded-control font-semibold interactive focus-ring ${pad}`}
    >
      {t("pricingUi.signUpFree")}
    </Link>
  ) : (
    // With accounts off there is nothing to sign up for and nothing is needed:
    // the lessons open as they are. A "coming soon" teaser would advertise a
    // backend that is off (docs/agent-access.md, R2).
    <Link
      href="/learn/00-prereqs"
      className={`surface-accent inline-flex items-center rounded-control font-semibold interactive focus-ring ${pad}`}
    >
      {t("home.startFirstLesson")}
    </Link>
  );
}

export function PricingPageContent() {
  const { t, locale } = useLocale();
  const loc = localeCode(locale);
  const configured = isAuthConfigured();
  const billingLive = isBillingConfigured();
  // Two switches. The wallet and Manage billing need only the backend, so a
  // subscriber can still cancel while the store is closed; everything that sells
  // needs the store open as well.
  const salesOpen = isSalesOpen();
  // What credits buy. With a metered tutor every sentence about that is another
  // one, under the same key with "Metered" at the end.
  const metered = isTutorMetered();
  const live = (key: string) => `pricingUi.${key}${metered ? "Metered" : ""}`;
  // The hero chip shows the wallet, and the tier cards need it to tell a
  // subscriber apart from a visitor.
  const { status: walletStatus, wallet, refetch } = useWallet();
  const plan = wallet && planState(wallet);
  const chosenPlan = useChosenPlan(salesOpen);
  const exampleShots = 1000;
  const tutorRatesHeadingId = useId();
  const hardwareRatesHeadingId = useId();
  const minTop = formatUsdWhole(TOPUP_MIN_USD);
  /** A credit figure with its localized, plural-aware unit. */
  const credits = (n: number) =>
    t("pricingUi.creditsCount", { n: formatCreditNumber(n, loc) }, roundCredits(n));

  const principles = [
    {
      title: t("pricingUi.principleLearning"),
      body: t("pricingUi.principleLearningBody"),
    },
    {
      title: t("pricingUi.principleWallet"),
      body: t(live("principleWalletBody"), { min: minTop }),
    },
    {
      title: t("pricingUi.principleLine"),
      body: t(live("principleLineBody")),
    },
  ];

  const faqs = [
    {
      q: t("pricingUi.faqLearningQ"),
      a: t(configured ? "pricingUi.faqLearningA" : "pricingUi.faqLearningANoAccount"),
    },
    { q: t("pricingUi.faqCreditsQ"), a: t(live("faqCreditsA")) },
    ...(metered
      ? [
          {
            q: t("pricingUi.faqTutorQ"),
            a: t("pricingUi.faqTutorA", {
              trial: TRIAL_QUESTIONS,
              free: trialModel(),
              plus: planModels("plus", loc),
              pro: planModels("pro", loc),
            }),
          },
        ]
      : []),
    { q: t("pricingUi.faqExpireQ"), a: t("pricingUi.faqExpireA") },
    { q: t("pricingUi.faqBackendsQ"), a: t(live("faqBackendsA")) },
    {
      q: t("pricingUi.faqProviderQ"),
      a: t("pricingUi.faqProviderA", { date: PRICES_AS_OF }),
    },
    salesOpen
      ? {
          q: t("pricingUi.faqBuyQ"),
          // The bounds are interpolated, not spelled into the answer: prose copies
          // of a published figure are exactly how the advertised floor and the
          // enforced floor come apart.
          a: t(live("faqBuyA"), { min: TOPUP_MIN_USD, max: TOPUP_MAX_USD }),
        }
      : {
          q: t("pricingUi.faqWhenQ"),
          a: metered
            ? t("pricingUi.faqWhenAMetered", { trial: TRIAL_QUESTIONS })
            : t(configured ? "pricingUi.faqWhenA" : "pricingUi.faqWhenANoAccount"),
        },
  ];

  return (
    <div className="relative overflow-hidden">
      <div className="relative max-w-6xl px-5 md:px-8 py-24">
        <header className="max-w-3xl">
          <p className="eyebrow mb-5">
            {t("pricingUi.eyebrow")}
          </p>
          <h1 className="font-display text-display-2xl tracking-tight text-(--ink)">
            {t("pricingUi.headlineBefore")}{" "}
            <span>
              {t("pricingUi.headlineFree")}
            </span>
            {t(live("headlineAfter"))}
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-(--mut) leading-relaxed">
            {t(configured ? live("heroBody") : "pricingUi.heroBodyNoAccount")}
          </p>
          <div
            className="mt-8 flex flex-wrap items-center gap-3"
            style={{ animationDelay: "200ms" }}
          >
            <span className="inline-flex items-center rounded-chip border border-(--bd) bg-(--field) px-3 py-1.5 text-sm font-medium text-(--mut) tabular-nums">
              {t("pricingUi.creditPeg")}
            </span>
            <span className="inline-flex items-center rounded-chip border border-(--bd) bg-(--field) px-3 py-1.5 text-sm font-medium text-(--mut) tabular-nums">
              {t("pricingUi.topUpFrom", { amount: minTop })}
            </span>
            <WalletBadge wallet={wallet} />
          </div>
        </header>

        <div className="mt-20 grid gap-5 sm:grid-cols-3">
          {principles.map((p) => (
            <div key={p.title} className="rounded-card glass p-6">
              <h2 className="font-display text-display-md text-(--ink)">{p.title}</h2>
              <p className="mt-2 text-sm text-(--mut) leading-relaxed">{p.body}</p>
            </div>
          ))}
        </div>

        <section aria-labelledby="tiers-heading" className="mt-24">
          {/* The Lambda's cancel_url lands here. Without this, a learner who backed
              out of Checkout returned to a page indistinguishable from a fresh
              visit, with no acknowledgement that nothing was charged. */}
          <CheckoutReturnNotice outcome="cancelled" />
          <div className="flex items-center gap-4 mb-4">
            <h2
              id="tiers-heading"
              // Focus lands here when "Check again" below brings the plan back.
              {...(billingLive && { tabIndex: -1 })}
              className={`font-display text-display-xl text-(--ink)${billingLive ? " focus-ring" : ""}`}
            >
              {t("pricingUi.tiersHeading")}
            </h2>
            <div className="flex-1 h-px bg-(--border-hairline)" />
          </div>
          <p className="max-w-3xl text-base text-(--mut) mb-6">{t("pricingUi.tiersIntro")}</p>

          {/* What credits buy today renders ABOVE the tier grid and the top-up,
              because every purchase control on this page is below it: two checkout
              buttons in the grid and the top-up's buy button. It used to sit after all
              three, which was survivable while its label read "Launch pricing:" and
              actively misleading once the label became "Before you buy:". Renaming a
              label does not move it. The structural assertion in pricing-page.test.tsx
              compares document position against every purchase control, so this cannot
              drift back silently. */}
          <div className="mb-12 rounded-card border border-warm/30 bg-warm/5 px-5 py-4 text-sm text-(--mut)">
            {salesOpen ? (
              <>
                <span className="font-semibold">{t("pricingUi.launchPricing")}</span>
                {t(live("launchPricingBody"))}
              </>
            ) : plan?.live ? (
              // "Billing has not launched yet" is wrong to say to a subscriber.
              <>
                <span className="font-semibold">{t("pricingUi.salesClosed")}</span>
                {t("pricingUi.salesClosedBody")}
              </>
            ) : (
              <>
                <span className="font-semibold">{t("pricingUi.earlyAccess")}</span>
                {t(live("earlyAccessBody"), { trial: TRIAL_QUESTIONS })}
              </>
            )}
          </div>

          {/* The way into the billing portal when no tier card carries it: the
              wallet did not load, the plan has ended and its invoices remain, or
              the subscription has no active tier because a payment failed. */}
          {billingLive && walletStatus === "error" && (
            <div className="mb-8">
              <BillingUnavailable
                refetch={refetch}
                returnTo={pricingPath(locale)}
                headingId="tiers-heading"
              />
            </div>
          )}
          {plan && plan.heldTier === null && plan.canManageBilling && (
            <section aria-labelledby="your-billing-heading" className="mb-8 flex max-w-[36rem] flex-col gap-3">
              <h3 id="your-billing-heading" className="text-sm font-semibold text-(--ink)">
                {t("pricingUi.yourBilling")}
              </h3>
              <PlanStatus plan={plan} />
              <ManageBillingButton returnTo={pricingPath(locale)} />
            </section>
          )}

          <div className="grid gap-5 lg:grid-cols-3 items-start">
            {TIERS.map((tier) => {
              const featured = tier.id === "plus";
              const copy = tierCopy(t, tier, credits, loc);
              const displayName =
                tier.id === "free" ? t("pricingUi.free") : tier.name;
              return (
                <div
                  key={tier.id}
                  className={`relative rounded-card glass p-7 flex flex-col ${
                    featured
                      ? "border-accent/60 lg:-translate-y-2"
                      : "shadow-(--shadow-resting)"
                  }`}
                >
                  {featured && (
                    // chip-selected, not `bg-accent-dark text-white`. In the light
                    // theme --accent-dark is #6f5636 and white computes 6.86:1, but
                    // .dark remaps --accent-dark to #a38560 — the light theme's raw
                    // --accent — where white is 3.45:1, under the 4.5:1 AA floor for
                    // this 12px badge, with no dark: override to catch it. The
                    // repo-wide contrast guard exempts bg-accent-dark on the
                    // assumption it carries its own legible ink, so nothing saw it.
                    // .chip-selected is the one sanctioned gold fill and is pinned in
                    // BOTH themes by token-contrast.test.ts (8.30:1 / 5.73:1).
                    <span className="absolute -top-3 left-7 inline-flex items-center rounded-chip chip-selected px-2.5 py-1 text-xs font-semibold">
                      {t("pricingUi.bestForRegulars")}
                    </span>
                  )}
                  <h3
                    className={`font-display text-display-md text-(--ink)${salesOpen ? " focus-ring" : ""}`}
                    {...(salesOpen && { id: planHeadingId(tier.id), tabIndex: -1 })}
                  >
                    {displayName}
                  </h3>
                  <p className="mt-1 text-sm text-(--mut) min-h-10">{copy.tagline}</p>
                  <p className="mt-5 flex items-baseline gap-1.5 tabular-nums">
                    <span className="font-mono text-display-lg text-(--ink)">
                      {formatUsdWhole(tier.priceUsdPerMonth)}
                    </span>
                    <span className="text-sm text-caption">
                      {tier.priceUsdPerMonth === 0
                        ? t("pricingUi.forever")
                        : t("pricingUi.perMonth")}
                    </span>
                  </p>
                  {tier.monthlyCredits > 0 && (
                    <p className="mt-1 font-mono text-sm text-accent-dark font-medium tabular-nums">
                      {t("pricingUi.creditsEveryMonth", {
                        credits: credits(tier.monthlyCredits),
                      })}
                    </p>
                  )}

                  <ul className="mt-6 space-y-3 flex-1">
                    {copy.features.map((f) => (
                      <li key={f} className="flex gap-2.5 text-sm text-(--mut)">
                        <svg
                          className="w-4 h-4 mt-0.5 shrink-0 text-accent-dark"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2.5}
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                        {f}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-7 pt-5 border-t border-(--bd)">
                    {tier.id === "free" ? (
                      <SignupCta size="sm" t={t} />
                    ) : (
                      <PaidPlanAction
                        tier={tier}
                        walletStatus={walletStatus}
                        plan={plan}
                        salesOpen={salesOpen}
                        chosen={chosenPlan === tier.id}
                        notOnSale={
                          <div className="flex flex-col gap-2">
                            <span className="inline-flex w-fit items-center rounded-control border border-(--bd) px-4 py-2 text-sm font-medium text-caption">
                              {t("pricingUi.launchingSoon")}
                            </span>
                            {configured && (
                              <Link
                                href="/login?mode=signup"
                                className="text-sm font-medium text-accent-dark hover:underline underline-offset-4 focus-ring rounded w-fit"
                              >
                                {t("pricingUi.startFreeWhileWait")}
                              </Link>
                            )}
                          </div>
                        }
                      />
                    )}
                    <p className="mt-3 text-xs text-caption">{copy.footnote}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* The server refuses a top-up without a paid tier, so a member known
              not to have one is not shown a button that can only fail. */}
          {salesOpen && walletStatus !== "error" && (!plan || plan.heldTier) && (
            <div className="mt-8">
              <TopUp held={walletStatus === "loading"} />
            </div>
          )}
        </section>

        <section aria-labelledby="estimator-heading" className="mt-24">
          <div className="flex items-center gap-4 mb-4">
            <h2
              id="estimator-heading"
              className="font-display text-display-xl text-(--ink)"
            >
              {t("pricingUi.estimatorHeading")}
            </h2>
            <div className="flex-1 h-px bg-(--border-hairline)" />
          </div>
          <p className="max-w-3xl text-base text-(--mut) mb-10">
            {t("pricingUi.estimatorIntro")}
          </p>
          <CostEstimator />
        </section>

        <section aria-labelledby="rates-heading" className="mt-24">
          <div className="flex items-center gap-4 mb-4">
            <h2 id="rates-heading" className="font-display text-display-xl text-(--ink)">
              {t("pricingUi.ratesHeading")}
            </h2>
            <div className="flex-1 h-px bg-(--border-hairline)" />
            <span className="text-sm text-caption">
              {t("pricingUi.ratesAsOf", { date: PRICES_AS_OF })}
            </span>
          </div>
          <p className="max-w-3xl text-base text-(--mut) mb-10">
            {t(live("ratesIntro"), { fee: TASK_FEE_CREDITS })}
          </p>

          <div className="grid gap-5 lg:grid-cols-5">
            <div className="lg:col-span-2 rounded-card glass overflow-hidden">
              <h3
                id={tutorRatesHeadingId}
                className="font-display text-display-md text-(--ink) px-6 pt-6"
              >
                {t("pricingUi.aiTutor")}
              </h3>
              <p className="px-6 pt-1 pb-4 text-sm text-(--mut)">
                {t(metered ? "pricingUi.tutorTypical" : "pricingUi.tutorTypicalNoTutor")}
              </p>
              {/* Named from the h3 that visually names it. Without this the two
                  rate tables are anonymous entries in a screen reader's table
                  list, which is the one place a reader chooses between them. */}
              <table className="w-full text-sm" aria-labelledby={tutorRatesHeadingId}>
                <thead>
                  {/* No "Tier" column: which plan has which model is on the tier
                      cards and in the FAQ, and only while the tutor is metered. */}
                  <tr className="border-t border-(--bd) text-left">
                    <th scope="col" className="px-6 py-2.5 font-medium text-caption">
                      {t("pricingUi.model")}
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-2.5 font-medium text-caption text-right"
                    >
                      {t("pricingUi.credits")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {TUTOR_RATES.map((r) => (
                    <tr key={r.model} className="border-t border-(--bd)">
                      <td className="px-6 py-3 font-medium text-(--ink)">{r.model}</td>
                      <td className="px-6 py-3 text-right tabular-nums text-(--mut)">
                        ~{r.typicalCreditsPerQuestion}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-3 rounded-card glass overflow-hidden">
              <h3
                id={hardwareRatesHeadingId}
                className="font-display text-display-md text-(--ink) px-6 pt-6"
              >
                {t("pricingUi.quantumHardware")}
              </h3>
              <p className="px-6 pt-1 pb-4 text-sm text-(--mut)">
                {t("pricingUi.hardwarePerShotPlusFee", { fee: TASK_FEE_CREDITS })}
              </p>
              {/* The table is wider than a phone, so this scroller is the only way
                  to reach the per-shot and 1,000-shot columns. A bare overflow div
                  cannot be focused, so in Safari a keyboard-only reader could not
                  scroll it at all. Same treatment circuit-diagram.tsx uses. */}
              <div
                className="overflow-x-auto focus-ring"
                tabIndex={0}
                role="region"
                aria-labelledby={hardwareRatesHeadingId}
              >
                <table
                  className="w-full text-sm min-w-[480px]"
                  aria-labelledby={hardwareRatesHeadingId}
                >
                  <thead>
                    <tr className="border-t border-(--bd) text-left">
                      <th scope="col" className="px-6 py-2.5 font-medium text-caption">
                        {t("pricingUi.backend")}
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 font-medium text-caption text-right"
                      >
                        {t("pricingUi.perShot")}
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-2.5 font-medium text-caption text-right"
                      >
                        {t("pricingUi.shotRun", {
                          n: exampleShots.toLocaleString(loc),
                        })}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {HARDWARE_RATES.map((r) => {
                      const total = jobCredits(r, exampleShots);
                      return (
                        <tr key={r.name} className="border-t border-(--bd)">
                          <td className="px-6 py-3">
                            <span className="font-medium text-(--ink)">{r.name}</span>
                            <span className="block text-xs text-caption">
                              {t(r.technologyKey)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-(--mut)">
                            {r.creditsPerShot}
                          </td>
                          <td className="px-6 py-3 text-right tabular-nums text-(--mut)">
                            {credits(total)}
                            <span className="block text-xs text-caption">
                              {formatUsd(creditsToUsd(total))}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {SIMULATOR_RATES.map((s) => {
                      return (
                        <tr key={s.name} className="border-t border-(--bd)">
                          <td className="px-6 py-3">
                            <span className="font-medium text-(--ink)">{s.name}</span>
                            <span className="block text-xs text-caption">
                              {t(s.descriptionKey)}
                            </span>
                          </td>
                          <td
                            className="px-3 py-3 text-right tabular-nums text-(--mut)"
                            colSpan={2}
                          >
                            {t("pricingUi.creditsPerMinute", {
                              n: s.creditsPerMinute,
                            })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="faq-heading" className="mt-24 max-w-3xl">
          <h2 id="faq-heading" className="font-display text-display-xl text-(--ink) mb-8">
            {t("pricingUi.faqHeading")}
          </h2>
          <div className="space-y-3">
            {faqs.map((f) => (
              <details
                key={f.q}
                className="group rounded-card glass"
              >
                <summary className="cursor-pointer list-none px-6 py-4 flex items-center justify-between gap-4 font-medium text-(--ink) focus-ring rounded-card">
                  {f.q}
                  <svg
                    className="w-4 h-4 shrink-0 text-caption transition-transform group-open:rotate-45"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                </summary>
                <p className="px-6 pb-5 text-sm text-(--mut) leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="pricing-cta-heading"
          className="mt-24 rounded-card glass px-6 py-12 sm:px-12 text-center"
        >
          <h2
            id="pricing-cta-heading"
            className="font-display text-display-xl text-(--ink) text-balance"
          >
            {t("pricingUi.ctaHeading")}
          </h2>
          <p className="mt-4 max-w-[36rem] mx-auto text-base text-(--mut)">
            {t(configured ? "pricingUi.ctaBody" : "pricingUi.ctaBodyNoAccount")}
          </p>
          <div className="mt-8 flex justify-center">
            <SignupCta t={t} />
          </div>
        </section>
      </div>
    </div>
  );
}
