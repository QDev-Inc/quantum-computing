// Opening a subscription Checkout without ever opening two.
//
// A member with two subscriptions is charged twice a month. Three things here
// stand in the way, and the webhook tolerates it if all of them fail:
//   1. A member who already has a subscription that can still charge them is
//      turned away, and the page sends them to the billing portal.
//   2. A customer has at most one open subscription session. Clicking again
//      returns the same page; choosing the other plan closes the first one, so
//      an old tab cannot be paid after a new one.
//   3. Two clicks that arrive together build the same idempotency key, and
//      Stripe answers both with the same session. Clicks on different plans do
//      not, so each looks again after opening its page, and only the newest
//      page stays open.
// Stripe's own "limit customers to one subscription" setting is a fourth, and is
// set in the Dashboard.

import { createHash } from "node:crypto";
import { taggedOurs } from "./ownership.mjs";
import { pauseBeforeRetry } from "./wallet-store.mjs";

const fingerprint = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32);

/**
 * The same request made twice within a couple of minutes gets the same key.
 *
 * The clock is part of it because Stripe replays whatever the FIRST request with
 * a key got, a server error included, for at least a day. Without it, one bad
 * answer would lock a buyer out until tomorrow.
 */
const KEY_WINDOW_MS = 2 * 60 * 1000;
export const idempotencyKey = (kind, value) =>
  `ql-${kind}-${Math.floor(Date.now() / KEY_WINDOW_MS)}-${fingerprint(value)}`;

/** Do not hand back a session about to close under the buyer. */
const MIN_REMAINING_SECONDS = 10 * 60;

/** Stripe is still working on an earlier request with this key. */
const isKeyBusy = (err) => err?.code === "idempotency_key_in_use" || err?.type === "StripeIdempotencyError";

/** The later of two sessions; ids settle a tie, so every caller picks the same one. */
const isNewer = (a, b) => {
  const [x, y] = [Number(a.created ?? 0), Number(b.created ?? 0)];
  return x === y ? a.id > b.id : x > y;
};

export function createSubscriptionCheckout({ stripe, subscriptionStanding }) {
  const listSessions = async (customer) =>
    (await stripe.checkout.sessions.list({ customer, limit: 100 })).data ?? [];
  const openOnes = (sessions) =>
    sessions.filter((s) => s.status === "open" && s.mode === "subscription" && taggedOurs(s.metadata) !== false);

  /**
   * Close these pages. `closed` says one of them was, and `failure` is Stripe's
   * refusal when one had stopped being open: it was just paid, or another
   * request closed it first.
   */
  async function close(sessions) {
    const results = await Promise.allSettled(sessions.map((s) => stripe.checkout.sessions.expire(s.id)));
    return {
      closed: results.some((r) => r.status === "fulfilled"),
      failure: results.find((r) => r.status === "rejected")?.reason,
    };
  }

  /** Whether this page is the one that stays open. Closes every older one. */
  async function settle(session, customer) {
    const listed = await listSessions(customer);
    // One of our own can have been closed by another request in the meantime.
    if (listed.some((s) => s.id === session.id && s.status !== "open")) return false;
    const rivals = openOnes(listed).filter((s) => s.id !== session.id);
    if (rivals.some((s) => isNewer(s, session))) return false;
    if (!(await close(rivals)).failure) return true;
    // Closed by its own request is as good as closed by this one. Paid is not.
    const now = await listSessions(customer);
    return rivals.every((r) => now.find((s) => s.id === r.id)?.status === "expired");
  }

  /**
   * `params` is the whole Checkout Session request. Resolves to
   * { alreadySubscribed: true } or { url }.
   */
  return async function openSubscriptionCheckout(params) {
    const { customer } = params;
    // Everything the buyer would see. An open session is handed back only when
    // it was made from an identical request: same plan, price and language.
    const offer = fingerprint(params);
    let lastError;
    // Closing a page cancels the unfinished subscription it held, but not
    // necessarily before the next look.
    let closedOne = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt > 0) await pauseBeforeRetry(attempt);
      const [standing, sessions] = await Promise.all([subscriptionStanding(customer), listSessions(customer)]);
      const open = openOnes(sessions);
      if (standing === "held") {
        // Paying a page still open in another tab would start a second plan.
        await close(open);
        return { alreadySubscribed: true };
      }
      // A declined card leaves the page open around an unfinished subscription.
      // That page is the way to finish, or closing it the way to choose again.
      // With no page of ours, the subscription came from somewhere else.
      if (standing === "unfinished" && open.length === 0 && !closedOne) return { alreadySubscribed: true };

      const same = open.find(
        (s) =>
          s.metadata?.offer === offer && s.url && Number(s.expires_at) - Date.now() / 1000 > MIN_REMAINING_SECONDS
      );
      const { closed, failure } = await close(open.filter((s) => s !== same));
      closedOne ||= closed;
      if (failure) {
        // Look again. If it was paid, the subscription it made is the answer.
        lastError = failure;
        continue;
      }
      if (same) return { url: same.url };

      try {
        // Stripe lists the newest first. Naming it in the key keeps the key fresh
        // after a session is closed: going from one plan to the other and back
        // must open a new page, not replay the closed one.
        const newest = sessions[0]?.id ?? null;
        const session = await stripe.checkout.sessions.create(
          { ...params, metadata: { ...params.metadata, offer } },
          { idempotencyKey: idempotencyKey("checkout", { params, newest }) }
        );
        if (await settle(session, customer).catch(() => false)) return { url: session.url };
        // Another page is newer, or could not be closed. Ours goes, and the next
        // look decides again.
        await close([session]);
        lastError = new Error("checkout: other subscription pages kept opening for this customer");
      } catch (err) {
        if (!isKeyBusy(err)) throw err;
        lastError = err;
      }
    }
    throw lastError;
  };
}
