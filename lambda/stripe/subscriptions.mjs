// What a member's subscription IS, asked of Stripe rather than read off an event.
//
// Stripe does not deliver events in order, and may deliver one days late. An
// event says what was true when it was made. So no event's own copy of a
// subscription is ever written to the wallet: every delivery that concerns one
// comes through withCurrentState(), which reads the subscription from Stripe and
// hands back one consistent set of fields (tier, status, period end, pending
// cancellation, id) for the caller to write together.
//
// Reading again is only half of it. Two deliveries can read Stripe at different
// moments and write in the opposite order. So the wallet row is read FIRST and
// carries a revision; Stripe is asked after that; and the write requires the
// revision to be unchanged. Whoever loses starts again from the top.
//
// The tier and the monthly grant come from the lookup_key of the price the
// subscription is on, through CATALOG. Metadata answers one question only: which
// member this is.
//
// This module reads. The writes belong to fulfillment.mjs, which passes its
// commit in, so the list of files that can move a balance does not grow.

import { CLAWBACK_RETRY, pauseBeforeRetry } from "./wallet-store.mjs";
import { idOf, planFor, subscriptionIsOurs, taggedOurs } from "./ownership.mjs";

/**
 * Pinned phrase for a subscription a person has to look at: one of ours with no
 * member id, one on a price CATALOG does not know, or a member holding two at
 * once. All of them answer 200, so a metric filter on this is the only signal.
 */
export const SUBSCRIPTION_REVIEW = "subscription needs review";

/** The statuses that carry a paid tier. past_due is in: Stripe is still retrying the card. */
const PAID = new Set(["active", "trialing", "past_due"]);

/** The statuses that make a second checkout wrong: this one can still charge the member. */
const BLOCKING = new Set(["active", "trialing", "past_due", "unpaid", "paused", "incomplete"]);

/**
 * How often a state write is tried, and how long after starting it may still
 * start another try. One of the competing deliveries wins every round, so eight
 * tries cover eight at once. The time limit keeps the last try, and a slow
 * answer from Stripe inside it, within the function's 29 seconds.
 */
const WRITE_ATTEMPTS = 8;
const WRITE_WINDOW_MS = 12_000;

const ENDED = new Set(["canceled", "incomplete_expired"]);

const TIER_RANK = { plus: 1, pro: 2 };

/** The item carrying the plan, or the first one when no price is known to CATALOG. */
function baseItem(subscription) {
  const items = subscription.items?.data ?? [];
  return items.find((item) => planFor(item?.price?.lookup_key)) ?? items[0];
}

/**
 * The wallet fields for one subscription. `tier` is undefined when a live
 * subscription is on a price CATALOG does not know: the caller then leaves the
 * stored tier alone, because taking a paying member's tier away over our own
 * configuration is the worse mistake.
 */
export function describeSubscription(subscription) {
  const { status } = subscription;
  const item = baseItem(subscription);
  const plan = planFor(item?.price?.lookup_key);
  const ended = ENDED.has(status);
  // Since the Basil API versions the period lives on the subscription ITEM. The
  // top-level field is what an older pin returned.
  const periodEnd = Number(item?.current_period_end ?? subscription.current_period_end);
  const currentPeriodEnd = !ended && periodEnd > 0 ? periodEnd : null;
  // Stripe records a pending cancellation as this flag or as a date, depending
  // on the subscription's billing mode and on where it was cancelled. A date
  // beyond the current period is not a cancellation at the end of it.
  const cancelAt = Number(subscription.cancel_at ?? 0);
  const cancelAtPeriodEnd =
    !ended &&
    (subscription.cancel_at_period_end === true ||
      (cancelAt > 0 && currentPeriodEnd !== null && cancelAt <= currentPeriodEnd));
  return {
    id: subscription.id,
    status,
    paid: PAID.has(status),
    tier: PAID.has(status) ? plan?.tier : "free",
    currentPeriodEnd,
    cancelAtPeriodEnd,
  };
}

/** Best first: one that is paid for, then one still owed, then the higher tier, then the newer. */
function compareStanding(a, b) {
  const standing = (s) => (PAID.has(s.status) ? 2 : BLOCKING.has(s.status) ? 1 : 0);
  const rank = (s) => TIER_RANK[describeSubscription(s).tier] ?? 0;
  return standing(b) - standing(a) || rank(b) - rank(a) || Number(b.created ?? 0) - Number(a.created ?? 0);
}

export function createSubscriptions({ stripe, readWallet }) {
  /** Every subscription of ours on a customer that has not been cancelled. */
  async function listSubscriptions(customer) {
    const page = await stripe.subscriptions.list({ customer, limit: 100 });
    return (page.data ?? []).filter((s) => taggedOurs(s.metadata) !== false);
  }

  /**
   * What stands in the way of a new subscription for this customer: "held" when
   * one can still charge them, "unfinished" when the only one there is still
   * waits for its first payment, or null.
   *
   * The two are told apart because a declined card at Checkout leaves an
   * incomplete subscription behind for up to 23 hours, and its page can still be
   * paid. checkout.mjs decides what to do about one.
   */
  async function subscriptionStanding(customer) {
    const statuses = (await listSubscriptions(customer)).map((s) => s.status).filter((s) => BLOCKING.has(s));
    if (statuses.length === 0) return null;
    return statuses.every((s) => s === "incomplete") ? "unfinished" : "held";
  }

  /**
   * The subscription that decides the member's plan. Usually the one the event
   * is about. When that one is not paid for, or the wallet is following a
   * different one, the customer's others are read too: cancelling one of two
   * must not take the tier of the one still being paid for.
   */
  async function deciding(subscription, member, item) {
    const following = item?.subscriptionId?.S;
    const customer = idOf(subscription.customer);
    const settled = PAID.has(subscription.status) && (!following || following === subscription.id);
    if (settled || !customer) return { chosen: subscription, live: 1 };
    const listed = await listSubscriptions(customer).catch((err) => {
      // A deleted customer has no other subscriptions. Throwing here would have
      // Stripe redeliver a cancellation that could then never be written.
      if (err?.code === "resource_missing") return [];
      throw err;
    });
    const others = listed.filter(
      (s) => s.id !== subscription.id && subscriptionIsOurs(s) && (s.metadata?.userId ?? member) === member
    );
    const all = [subscription, ...others].sort(compareStanding);
    return { chosen: all[0], live: all.filter((s) => PAID.has(s.status)).length };
  }

  /**
   * Read what is true now and hand it to `commit({ member, item, subscription,
   * fields })`, which writes it. `item` is the wallet row; `fields` go straight
   * into the store's write. CLAWBACK_RETRY from `commit` means the row moved, and
   * everything is read again. Any other return value ends the loop.
   *
   * `hint` is the member id the event itself carries. It only saves a round
   * trip: the wallet has to be read before Stripe is asked, and the wallet's key
   * is the member. The subscription's own metadata is what counts.
   *
   * Returns { foreign: true } for another product's subscription,
   * { unattributed: true } for one of ours with no member id, or { result }.
   */
  async function withCurrentState(evt, subscriptionId, hint, commit) {
    let member = hint;
    const started = Date.now();
    for (let attempt = 0; attempt < WRITE_ATTEMPTS && Date.now() - started < WRITE_WINDOW_MS; ) {
      const item = member ? await readWallet(member) : null;
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      if (!subscriptionIsOurs(subscription)) return { foreign: true };
      const userId = subscription.metadata?.userId;
      if (!userId) return { unattributed: true };
      if (userId !== member) {
        // The wrong row, or none, was read before Stripe. Read the right one
        // first and ask again. A member id never changes, so this is one lap.
        member = userId;
        continue;
      }
      const { chosen, live } = await deciding(subscription, member, item);
      const state = describeSubscription(chosen);
      const result = await commit({
        member,
        item,
        subscription,
        fields: {
          setTier: state.tier,
          setSubStatus: state.status,
          subscription: {
            id: state.id,
            currentPeriodEnd: state.currentPeriodEnd,
            cancelAtPeriodEnd: state.cancelAtPeriodEnd,
            seenRev: Number(item?.subscriptionRev?.N ?? 0),
          },
        },
      });
      if (result === CLAWBACK_RETRY) {
        attempt += 1;
        await pauseBeforeRetry(attempt);
        continue;
      }
      if (state.paid && !state.tier) {
        console.error(
          `${evt.type}: the plan's price is not in the catalog, tier left as it was; ${SUBSCRIPTION_REVIEW}`,
          evt.id,
          state.id
        );
      }
      if (live > 1) {
        console.error(
          `${evt.type}: the member is paying for ${live} subscriptions at once; ${SUBSCRIPTION_REVIEW}`,
          evt.id,
          member
        );
      }
      return { result };
    }
    // Contended past the budget. Throw, so the webhook answers 500 and Stripe
    // delivers again: a write must never be dropped on the floor.
    throw new Error(`${evt.type}: wallet write contended past retry budget for ${member}`);
  }

  /**
   * The plan ONE invoice paid for, as its CATALOG entry, or undefined. Read from
   * the invoice's own line rather than from the subscription: a payment event
   * delivered after a plan change must grant the plan that was paid for.
   *
   * The line usually names its price by id only, so the id is matched to the
   * subscription's items, and Stripe is asked only when it is not there.
   */
  async function planPaidBy(invoice, subscription) {
    for (const line of invoice.lines?.data ?? []) {
      const details = line.parent?.subscription_item_details;
      const recurring = line.parent ? Boolean(details) : line.type === "subscription"; // older shape
      if (!recurring || (details?.proration ?? line.proration)) continue;
      const price = line.pricing?.price_details?.price ?? line.price;
      const priceId = idOf(price);
      if (!priceId) continue;
      const known =
        price.lookup_key ??
        (subscription.items?.data ?? []).find((i) => i.price?.id === priceId)?.price.lookup_key ??
        (await stripe.prices.retrieve(priceId)).lookup_key;
      const plan = planFor(known);
      if (!plan) continue;
      const discount = (line.discount_amounts ?? []).reduce((sum, d) => sum + Number(d.amount ?? 0), 0);
      return { plan, dueCents: Number(line.amount) - discount };
    }
    return undefined;
  }

  return { subscriptionStanding, withCurrentState, planPaidBy };
}
