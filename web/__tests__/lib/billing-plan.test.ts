import { planState } from "@/lib/billing-plan";
import type { Wallet } from "@/lib/billing-client";

const NOW = Date.UTC(2027, 0, 10);
const LATER = NOW / 1000 + 86_400;
const state = (over: Partial<Wallet>) =>
  planState({ tier: "free", credits: 0, subscriptionStatus: null, ...over }, NOW);

test.each(["active", "trialing", "past_due", "unpaid", "paused"])(
  "%s is still a subscription, so no second plan is offered",
  (subscriptionStatus) => expect(state({ subscriptionStatus }).live).toBe(true),
);

test.each(["canceled", "incomplete", "incomplete_expired", null])("%s leaves the account free to buy", (s) =>
  expect(state({ subscriptionStatus: s }).live).toBe(false),
);

test("a first payment that never went through is not a plan with a failed payment", () => {
  // The way to finish it is the plan's own Subscribe button, not a new card in the portal.
  expect(state({ subscriptionStatus: "incomplete", hasBillingAccount: true })).toMatchObject({
    paymentFailed: false,
    canManageBilling: true,
  });
});

test("a paid tier counts as a plan even with no status on record", () => {
  expect(state({ tier: "pro" })).toMatchObject({ heldTier: "pro", live: true });
});

test("an active plan renews; a cancelled one ends", () => {
  const plus = { tier: "plus", subscriptionStatus: "active", currentPeriodEnd: LATER } as const;
  expect(state(plus)).toMatchObject({ renewsAt: LATER, endsAt: null });
  expect(state({ ...plus, cancelAtPeriodEnd: true })).toMatchObject({
    renewsAt: null,
    endsAt: LATER,
  });
});

test("no date is given when it is missing, already past, or the payment failed", () => {
  const plus = { tier: "plus", subscriptionStatus: "active" } as const;
  for (const over of [
    plus,
    { ...plus, currentPeriodEnd: null },
    { ...plus, currentPeriodEnd: NOW / 1000 - 60 },
    { ...plus, subscriptionStatus: "past_due", currentPeriodEnd: LATER },
  ]) {
    expect(state(over)).toMatchObject({ renewsAt: null, endsAt: null });
  }
});

test("the portal is offered to anyone Stripe knows, and to nobody else", () => {
  expect(state({}).canManageBilling).toBe(false);
  expect(state({ hasBillingAccount: true }).canManageBilling).toBe(true);
  // An older backend sends no hasBillingAccount; an ended plan still has invoices.
  expect(state({ subscriptionStatus: "canceled" }).canManageBilling).toBe(true);
});
