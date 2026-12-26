// Stripe objects in the shape the pinned API version sends them, and a stub
// client whose answers can change between two calls. The suites share one copy so
// that a fixture in a retired shape cannot keep one of them green.

import { CATALOG, PRODUCT_METADATA } from "../catalog.mjs";

export const PERIOD_END = 1_800_000_000;
const priceIdOf = (lookupKey) => `price_${lookupKey}`;

/** One of our subscriptions. `metadata` replaces the whole object when given. */
export function subscription({
  id = "sub_1",
  userId = "user-9",
  lookupKey = "ql_plus_monthly",
  status = "active",
  periodEnd = PERIOD_END,
  ...over
} = {}) {
  return {
    id,
    object: "subscription",
    customer: "cus_1",
    status,
    created: 1,
    cancel_at: null,
    cancel_at_period_end: false,
    metadata: { ...PRODUCT_METADATA, userId },
    items: {
      data: [
        { id: "si_1", current_period_end: periodEnd, price: { id: priceIdOf(lookupKey), lookup_key: lookupKey } },
      ],
    },
    ...over,
  };
}

const PRICE_CENTS = { ql_plus_monthly: 1900, ql_pro_monthly: 5900 };

/** The line a plan's period puts on an invoice. */
export function planLine(lookupKey = "ql_plus_monthly", { proration = false, amount = PRICE_CENTS[lookupKey], ...over } = {}) {
  return {
    amount,
    discount_amounts: [],
    parent: {
      type: "subscription_item_details",
      subscription_item_details: { subscription_item: "si_1", proration },
    },
    pricing: { type: "price_details", price_details: { price: priceIdOf(lookupKey) } },
    ...over,
  };
}

/** A paid invoice for one period of a plan. */
export function paidInvoice({ id = "in_1", sub = "sub_1", userId = "user-9", lookupKey = "ql_plus_monthly", ...over } = {}) {
  return {
    id,
    object: "invoice",
    billing_reason: "subscription_cycle",
    amount_paid: PRICE_CENTS[lookupKey],
    parent: {
      type: "subscription_details",
      subscription_details: { subscription: sub, metadata: { ...PRODUCT_METADATA, userId } },
    },
    lines: { data: [planLine(lookupKey)] },
    ...over,
  };
}

/** The Checkout Session that opened a subscription, as its completion event carries it. */
export function subscriptionSession({ id = "cs_1", sub = "sub_1", userId = "user-9", ...over } = {}) {
  return {
    id,
    object: "checkout.session",
    mode: "subscription",
    payment_status: "paid",
    client_reference_id: userId,
    subscription: sub,
    metadata: { ...PRODUCT_METADATA, userId, kind: "subscription" },
    ...over,
  };
}

/**
 * A client backed by a mutable map of subscriptions: `stripe.subs.set("sub_1",
 * ...)` between two deliveries is Stripe moving on. Every retrieve returns the
 * current entry, and list leaves out cancelled ones, as Stripe does by default.
 */
export function fakeStripe({ subscriptions = [subscription()], paymentIntent = "pi_renewal", payments, prices = {} } = {}) {
  const subs = new Map(subscriptions.map((s) => [s.id, s]));
  const calls = { subsRetrieve: [], subsList: [], invoicesRetrieve: [], pricesRetrieve: [] };
  return {
    subs,
    calls,
    subscriptions: {
      retrieve: async (id) => {
        calls.subsRetrieve.push(id);
        return structuredClone(subs.get(id));
      },
      list: async (params) => {
        calls.subsList.push(params);
        const data = [...subs.values()].filter((s) => s.customer === params.customer && s.status !== "canceled");
        return { data: structuredClone(data) };
      },
    },
    invoices: {
      retrieve: async (id, opts) => {
        calls.invoicesRetrieve.push({ id, opts });
        return { payments: { data: payments ?? (paymentIntent ? [{ payment: { payment_intent: paymentIntent } }] : []) } };
      },
    },
    prices: {
      retrieve: async (id) => {
        calls.pricesRetrieve.push(id);
        const lookupKey = Object.keys(CATALOG).find((k) => priceIdOf(k) === id) ?? null;
        return prices[id] ?? { id, lookup_key: lookupKey };
      },
    },
  };
}
