"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, localeCode } from "@/i18n";
import { TIER_NAME } from "@/lib/billing-plan";
import { hasArrived, takePendingCheckout, type PendingCheckout } from "@/lib/pending-checkout";
import { formatCreditNumber, roundCredits } from "@/lib/pricing";
import { SUPPORT_EMAIL } from "@/lib/site";
import { useWallet } from "@/components/pricing/use-wallet";

export type CheckoutOutcome = "success" | "cancelled";

/**
 * Waits between reads of the wallet after a payment, about a minute in all.
 * Stripe's confirmation usually lands within seconds, so the first reads come
 * quickly.
 */
export const POLL_DELAYS_MS = [
  1000, 2000, 2000, 3000, 3000, 5000, 5000, 10_000, 10_000, 10_000, 10_000,
];

/**
 * The return legs of a Stripe Checkout, honoured.
 *
 * Every session the Lambda creates sends the learner back to
 * `/workspace?checkout=success` or `/pricing?checkout=cancelled` (or the
 * Spanish pricing page).
 *
 * It reads the parameter from `window.location.search` and clears it with
 * `history.replaceState`, touching the Next router not at all. `useSearchParams`
 * on a statically exported page forces a Suspense boundary onto every host for
 * one string, and `useRouter` would make this component unmountable in any test
 * that has not stubbed next/navigation — for a notice that is invisible on every
 * ordinary visit, neither is a reasonable price. The parameter is stripped so a
 * reload does not re-announce a purchase.
 *
 * After a payment the credits come from the webhook, so the notice first says
 * they are on the way, then reads the wallet until they are there and says so
 * in the same status region, where a screen reader announces it. If they have
 * not come after the last read, it says the payment was received and gives the
 * support address.
 */
export function CheckoutReturnNotice({ outcome }: { outcome: CheckoutOutcome }) {
  const { t, locale } = useLocale();
  const [shown, setShown] = useState(false);
  const [pending, setPending] = useState<PendingCheckout | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const { status, wallet, refetch } = useWallet();
  // Read the URL exactly once per mount, so a later re-render cannot re-latch a
  // notice the learner has just dismissed.
  const read = useRef(false);

  // First mount only. This MUST be a post-hydration effect — the statically
  // exported HTML carries no query string, so reading it during render (or in a
  // state initializer) is a hydration mismatch on exactly the visits that matter.
  // Same trade, and the same disable, as playground-bench.tsx's share-hash read.
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const url = new URL(window.location.href);
    if (url.searchParams.get("checkout") !== outcome) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown(true);
    setPending(takePendingCheckout());
    url.searchParams.delete("checkout");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
  }, [outcome]);

  const success = outcome === "success";
  const arrived = shown && success && wallet !== null && hasArrived(pending, wallet);
  // Only once the page's own first read has answered: before that sign-in may
  // not be ready, and a read would be counted against the limit for nothing.
  const polling =
    shown && success && !arrived && !gaveUp && (status === "ready" || status === "error");

  useEffect(() => {
    if (!polling) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const step = (i: number) => {
      if (i === POLL_DELAYS_MS.length) {
        setGaveUp(true);
        return;
      }
      timer = setTimeout(() => {
        void refetch().then(() => {
          if (!stopped) step(i + 1);
        });
      }, POLL_DELAYS_MS[i]);
    };
    step(0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [polling, refetch]);

  if (!shown) return null;

  let message: string;
  if (!success) message = t("pricingUi.checkoutCancelled");
  else if (arrived && wallet) {
    const balance = t(
      "pricingUi.creditsCount",
      { n: formatCreditNumber(wallet.credits, localeCode(locale)) },
      roundCredits(wallet.credits),
    );
    message =
      wallet.tier !== "free" && (pending === null || pending.tier !== null)
        ? t("pricingUi.checkoutPlanArrived", { name: TIER_NAME[wallet.tier], credits: balance })
        : t("pricingUi.checkoutCreditsArrived", { credits: balance });
  } else if (gaveUp) message = t("pricingUi.checkoutLate");
  else message = t(pending?.tier ? "pricingUi.checkoutSuccessPlan" : "pricingUi.checkoutSuccess");

  return (
    <div
      role="status"
      data-testid={`checkout-${outcome}`}
      className={`mb-6 flex items-start gap-4 rounded-card border px-5 py-4 text-sm ${
        success ? "border-accent/40 bg-accent/5 text-(--ink)" : "border-(--bd) text-(--mut)"
      }`}
    >
      <p className="flex-1">
        {message}
        {success && gaveUp && !arrived && (
          <>
            {" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-4 focus-ring">
              {SUPPORT_EMAIL}
            </a>
          </>
        )}
      </p>
      <button
        type="button"
        onClick={() => setShown(false)}
        className="shrink-0 rounded text-xs font-medium text-caption hover:text-(--ink) focus-ring"
      >
        {t("pricingUi.dismissNotice")}
      </button>
    </div>
  );
}
