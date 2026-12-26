// Which Stripe objects belong to Quantum Learner.
//
// The Stripe account belongs to QDEV and may serve more than one product. A
// webhook endpoint is subscribed to event TYPES for the whole account, so this
// handler is told about every session, invoice, refund and dispute on it. An
// object that belongs to another product must pass through without a write and
// without an alarm, or the alarms stop meaning anything. An object that is ours
// and cannot be attributed to a member must still alarm: that is someone's money.
//
// The product tag in metadata decides whenever it is present. Without one, two
// marks still count as ours, because no other product would carry them: a price
// whose lookup_key is in CATALOG, and a session with the `credits` field that
// only this function writes. A subscription made by hand in the Dashboard on one
// of our prices is therefore handled rather than dropped in silence.

import { CATALOG, PRODUCT_METADATA } from "./catalog.mjs";

/** Normalize `string | Object | null` to an id — every Stripe reference may
 *  arrive expanded depending on the endpoint's configuration. */
export function idOf(ref) {
  if (typeof ref === "string") return ref;
  return typeof ref?.id === "string" ? ref.id : undefined;
}

/** true: tagged ours. false: tagged as another product. undefined: no tag. */
export function taggedOurs(metadata) {
  const tag = metadata?.product;
  return tag ? tag === PRODUCT_METADATA.product : undefined;
}

export function sessionIsOurs(session) {
  return taggedOurs(session.metadata) ?? session.metadata?.credits !== undefined;
}

/** The CATALOG entry a price's lookup_key names, if it is a plan we sell. */
export function planFor(lookupKey) {
  const spec = Object.hasOwn(CATALOG, lookupKey ?? "") ? CATALOG[lookupKey] : undefined;
  return spec?.mode === "subscription" ? spec : undefined;
}

export function subscriptionIsOurs(subscription) {
  return (
    taggedOurs(subscription.metadata) ??
    (subscription.items?.data ?? []).some((item) => planFor(item?.price?.lookup_key))
  );
}

/**
 * Whether the money behind a Charge or a Dispute was paid for one of our
 * purchases. Asked only when no receipt was found, to choose between an alarm
 * and silence.
 *
 * A top-up's PaymentIntent carries the tag itself. A subscription's does not
 * (Checkout has no parameter for it), but its customer does. Anything that stays
 * unknown answers true: a false alarm costs a look, a missed one costs credits
 * that nobody reclaims.
 */
export async function paymentIsOurs(stripe, obj) {
  const direct = taggedOurs(obj.metadata);
  if (direct !== undefined) return direct;
  try {
    const paymentIntent = idOf(obj.payment_intent);
    if (paymentIntent) {
      const pi = await stripe.paymentIntents.retrieve(paymentIntent, { expand: ["customer"] });
      if (pi.customer?.deleted) return true;
      return taggedOurs(pi.metadata) ?? taggedOurs(pi.customer?.metadata) ?? false;
    }
    const customerId = idOf(obj.customer);
    if (customerId) {
      const customer = await stripe.customers.retrieve(customerId);
      if (customer.deleted) return true;
      return taggedOurs(customer.metadata) ?? false;
    }
  } catch {
    return true;
  }
  return true;
}
