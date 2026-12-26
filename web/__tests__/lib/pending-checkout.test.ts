/**
 * @jest-environment jsdom
 */
import { hasArrived, rememberCheckout, takePendingCheckout } from "@/lib/pending-checkout";
import type { Wallet } from "@/lib/billing-client";

const wallet = (over: Partial<Wallet> = {}): Wallet => ({
  tier: "free",
  credits: 0,
  subscriptionStatus: null,
  ...over,
});
beforeEach(() => sessionStorage.clear());

test("is read once, then forgotten", () => {
  rememberCheckout("plus", wallet({ credits: 100, clawbackOwedCredits: 40 }));
  expect(takePendingCheckout()).toEqual({ tier: "plus", before: 60 });
  expect(takePendingCheckout()).toBeNull();
});

test.each(["not json", "null", '{"tier":"enterprise","before":"x"}'])(
  "bad stored text (%s) never breaks the page",
  (raw) => {
    sessionStorage.setItem("ql-checkout", raw);
    expect(takePendingCheckout() ?? { tier: null, before: null }).toEqual({
      tier: null,
      before: null,
    });
  },
);

test("a plan has arrived when both the tier and the credits are there", () => {
  const pending = { tier: "plus", before: 0 } as const;
  expect(hasArrived(pending, wallet())).toBe(false);
  expect(hasArrived(pending, wallet({ tier: "plus" }))).toBe(false);
  expect(hasArrived(pending, wallet({ credits: 50 }))).toBe(false);
  expect(hasArrived(pending, wallet({ tier: "plus", credits: 50 }))).toBe(true);
});
