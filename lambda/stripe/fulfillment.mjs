// Money coming IN: what a settled purchase grants, and the debt it clears first.
//
// The two fulfillment paths — a Checkout Session (a top-up's credits, or a
// subscription's tier light-up) and a paid subscription invoice (the period's
// credits) — plus the split every grant goes through: an owing learner's money
// pays down clawbackOwedCredits before any of it becomes spendable. The writes
// of subscription state are here as well, because a paid invoice makes both at
// once; what that state IS comes from subscriptions.mjs, never from an event.
// The Stripe-shape helpers live here too, because the invoice path is where
// Stripe's object relocations have bitten this handler (invoiceSubscriptionId).
//
// Split out of index.mjs on 2026-09-02, alongside clawback.mjs. Every write goes
// through the injected store's applyOnce; fulfillment.test.mjs drives these
// paths directly. index.mjs still owns the switch that decides which event
// reaches which path.

import { ALREADY_GRANTED, CLAWBACK_RETRY, pauseBeforeRetry } from "./wallet-store.mjs";
import { CLAWBACK_UNRECLAIMED } from "./clawback.mjs";
import { idOf, sessionIsOurs, taggedOurs } from "./ownership.mjs";
import { createSubscriptions, SUBSCRIPTION_REVIEW } from "./subscriptions.mjs";

export { idOf } from "./ownership.mjs";

/**
 * The mirror of CLAWBACK_UNRECLAIMED for money coming IN. Every branch that
 * ends a settled purchase without moving the wallet ends with this phrase, and
 * one metric filter pins it, so a grant-side branch added later is covered for
 * free. It has to be an umbrella rather than one literal per branch because
 * these paths all answer 200: Stripe marks the event delivered and never
 * retries, so an unwatched branch is a buyer who paid and was never credited.
 */
export const GRANT_WITHHELD = "credits NOT granted";

/**
 * Pinned phrase for a paid invoice that came from changing a plan rather than
 * from a new period. No credits are added for one: the amount is a proration,
 * and how much of a grant it buys is a rule nobody has settled. Plan changes are
 * switched off in the billing portal, so one of these means a change was made
 * some other way and a person has to decide what the member is due.
 */
export const PLAN_CHANGE_UNGRANTED = "plan change invoice paid, no credits added";

/** The invoices that pay for a period: the first one, and each renewal. */
const PERIOD_REASONS = new Set(["subscription_create", "subscription_cycle"]);

// Where the subscription id lives on an Invoice, across API versions.
//
// The shape of evt.data.object is decided by the API version pinned on the
// WEBHOOK ENDPOINT in the Stripe Dashboard, NOT by the SDK's apiVersion at the
// bottom of this file: that pin only shapes our outbound REST calls, while the
// event object is parsed verbatim out of the raw request body. So this handler
// can be handed either shape at any time and must read both.
//
// Modern (the vendored stripe 18.5.0 Invoice type in
// node_modules/stripe/types/Invoices.d.ts): there is NO top-level
// `subscription` property at all; the id moved to
// parent.subscription_details.subscription. Reading only the retired
// top-level field is exactly what made every subscription credit grant fail
// silently: the id came back undefined, the handler returned early, and the
// route still answered 200.
//
// Legacy (an endpoint still pinned to an API version from before the move):
// obj.subscription.
//
// Either form may be an expanded Subscription object instead of a bare id
// string (the type is `string | Stripe.Subscription`), so normalize to the id.
export function invoiceSubscriptionId(invoice) {
  return idOf(invoice.parent?.subscription_details?.subscription ?? invoice.subscription);
}

// Does this invoice claim to have come from a subscription? Used ONLY to
// decide whether an unresolvable subscription id is worth shouting about. A
// genuine one-off invoice (billing_reason "manual", parent.type
// "quote_details", or no parent at all) legitimately has no subscription and
// must stay quiet, or the noise trains us to ignore the signal.
//
// billing_reason is checked as well as parent.type because it is the field
// that would survive ANOTHER relocation of the id: if Stripe moves the
// subscription reference a second time, `parent` may be gone too, but
// billing_reason "subscription_cycle" still tells us a renewal just went
// uncredited.
export function looksSubscriptionInvoice(invoice) {
  return (
    invoice.parent?.type === "subscription_details" ||
    (typeof invoice.billing_reason === "string" &&
      invoice.billing_reason.startsWith("subscription"))
  );
}

/** Metadata Stripe copies from the subscription onto its invoices, across versions. */
const invoiceMetadata = (invoice) =>
  invoice.parent?.subscription_details?.metadata ?? invoice.subscription_details?.metadata;

/**
 * Split a purchase between clearing debt and adding spendable credits, given the
 * wallet row. See splitAgainstDebt below for the rule.
 */
function splitDebt(item, credits) {
  const owed = Number(item?.clawbackOwedCredits?.N ?? 0);
  // expectedOwed is the OCC token for the paydown: applyOnce pins the wallet
  // leg to the value read here, so a concurrent paydown cancels the
  // transaction instead of compounding into a negative, gate-wedging debt.
  if (!(owed > 0)) return { deltaCredits: credits, owedCredits: 0 };
  const applied = Math.min(owed, credits);
  return { deltaCredits: credits - applied, owedCredits: -applied, expectedOwed: owed };
}

/**
 * `stripe` is the Stripe client (the invoice path re-retrieves the invoice, and
 * every subscription path re-reads the subscription); `store` is a
 * createWalletStore() instance, the only way anything here reaches the wallet
 * table.
 */
export function createFulfillment({ stripe, store }) {
  const { readWallet, applyOnce, receiptRowLeg, grantMarkerLeg } = store;
  const { subscriptionStanding, withCurrentState, planPaidBy } = createSubscriptions({ stripe, readWallet });

  /**
   * The PaymentIntent behind a paid invoice. `Invoice.charge` and
   * `Invoice.payment_intent` were BOTH removed in Basil; the surviving link is
   * `payments[].payment.payment_intent`, and `payments` is not expanded on the
   * raw webhook payload, so the invoice must be re-retrieved.
   *
   * A read that FAILS is thrown. Nothing has been written at that point, so the
   * webhook answers 500 and Stripe's next delivery makes the grant with its
   * receipt. Carrying on without one would be permanent: the grant marker stops
   * any later delivery from adding it.
   *
   * An invoice can carry several payments, cancelled ones included. The answer
   * is the one that was paid, and nothing when two were: a receipt filed under
   * one of them would take the whole grant back when only that part of the money
   * is refunded. Entries with no status at all are an older shape, where the
   * first is the only one.
   */
  async function invoicePaymentIntent(invoiceId) {
    const full = await stripe.invoices.retrieve(invoiceId, { expand: ["payments"] });
    const entries = full?.payments?.data ?? [];
    const paid = entries.filter((p) => p?.status === "paid");
    if (paid.length > 1) return undefined;
    const entry = paid[0] ?? (entries.some((p) => p?.status) ? undefined : entries[0]);
    return idOf(entry?.payment?.payment_intent);
  }

  /**
   * Split a purchase between clearing debt and adding spendable credits.
   *
   * Product rule: an owing learner must CLEAR the debt — so money pays down
   * `clawbackOwedCredits` before any of it becomes spendable. A purchase
   * smaller than the debt adds nothing spendable, which is the honest outcome:
   * the learner is buying their way back to zero, and the top-up surface says
   * so rather than quietly crediting a balance they cannot use.
   */
  async function splitAgainstDebt(sub, credits) {
    return splitDebt(await readWallet(sub), credits);
  }

  /**
   * Grant credits through the debt split, retrying a lost paydown race against
   * freshly read state — the same loop-and-reread discipline reclaim() uses,
   * with the same ending: past the budget, throw so Stripe redelivers.
   */
  async function grantThroughDebt(evt, sub, credits, extra) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const split = await splitAgainstDebt(sub, credits);
      const outcome = await applyOnce({ eventId: evt.id, sub, ...split, ...extra });
      if (outcome === ALREADY_GRANTED) {
        return { sub, deltaCredits: 0, owedDelta: 0, outcome: "already-granted" };
      }
      if (outcome !== CLAWBACK_RETRY) {
        return {
          sub,
          deltaCredits: split.deltaCredits,
          owedDelta: split.owedCredits,
          outcome: outcome ? "applied" : "replay",
        };
      }
      // Lost the race: loop, re-read the debt, recompute the split.
      await pauseBeforeRetry(attempt);
    }
    throw new Error(`${evt.type}: debt paydown contended past retry budget for ${sub}`);
  }

  /**
   * Fulfill a Checkout Session: credits for a top-up, tier light-up for a
   * subscription. Shared by checkout.session.completed and
   * checkout.session.async_payment_succeeded — for delayed-notification
   * methods (Klarna, Cash App, Amazon Pay, ACH) the session "completes" with
   * payment_status "unpaid" BEFORE any money moves, and the money outcome
   * arrives later as async_payment_succeeded/failed. Stripe's fulfillment
   * contract: fulfill when payment_status != "unpaid" ("no_payment_required",
   * e.g. a 100%-off promotion, still fulfills); an unpaid session fulfills
   * nothing and waits. The unpaid completion writes nothing, so the eventual
   * async_payment_succeeded grants; and the session's GRANT# marker means a
   * second event for the same session, whatever its id, grants nothing.
   */
  async function fulfillCheckoutSession(evt, obj) {
    // Settlement first, identity second — deliberately in that order. An
    // unpaid session is a non-event and must stay quiet; a SETTLED one with
    // nobody to credit is money taken and withheld, and has to say so.
    if (obj.payment_status === "unpaid") return; // money not settled yet
    if (!sessionIsOurs(obj)) return; // another product's sale on this account
    const sub = obj.client_reference_id;
    if (!sub) {
      console.error(
        `${evt.type}: settled session carries no client_reference_id; ${GRANT_WITHHELD}`,
        evt.id,
        obj.id
      );
      return;
    }
    if (obj.mode === "payment") {
      const credits = Number(obj.metadata?.credits);
      if (Number.isFinite(credits) && credits > 0) {
        return await grantThroughDebt(evt, sub, credits, {
          receiptLeg: receiptRowLeg(idOf(obj.payment_intent), sub, credits, Number(obj.amount_total)),
          markerLeg: grantMarkerLeg(obj.id, sub, evt.id, credits),
        });
      } else {
        // The credit count is written into metadata server-side at session
        // creation, so its absence means the session was minted somewhere
        // else (a Dashboard payment link, an older deploy) — the buyer paid
        // and there is nothing here that says what they bought.
        console.error(
          `${evt.type}: settled top-up session carries no usable metadata.credits; ${GRANT_WITHHELD}`,
          evt.id,
          obj.id,
          sub
        );
      }
    } else if (obj.mode === "subscription") {
      // Credits for the period arrive on invoice.paid; here we only light up
      // the tier immediately so the UI reflects the purchase without waiting.
      return await syncSubscription(evt, idOf(obj.subscription), sub);
    }
  }

  /**
   * Write what Stripe says about a subscription NOW: tier, status, period end,
   * pending cancellation. Every event about a subscription's state ends here, so
   * the order they arrive in does not matter, and one that arrives after the
   * subscription was cancelled finds it cancelled.
   */
  async function syncSubscription(evt, subscriptionId, hint) {
    const { unattributed, result } = subscriptionId
      ? await withCurrentState(evt, subscriptionId, hint, async ({ member, fields }) => {
          const outcome = await applyOnce({ eventId: evt.id, sub: member, ...fields });
          return outcome === CLAWBACK_RETRY ? outcome : { sub: member, outcome: outcome ? "applied" : "replay" };
        })
      : { unattributed: true };
    if (unattributed) {
      console.error(
        `${evt.type}: no member id for a subscription of ours, nothing written; ${SUBSCRIPTION_REVIEW}`,
        evt.id,
        subscriptionId
      );
    }
    return result;
  }

  /**
   * What a paid subscription invoice is worth in credits, and the legs that go
   * with the grant. Zero credits, with the reason logged, unless ALL of these
   * hold: the invoice opens a period (subscription_create or
   * subscription_cycle), it carries a line for a plan in CATALOG that is not a
   * proration, and the money paid covers that line. A $0 invoice, one settled
   * from the customer's Stripe balance, and one covered only in part all fail
   * the last test. Credits are never issued without the payment for them, so
   * those go to a person instead.
   */
  async function periodGrant(evt, invoice, subscription, member) {
    const ids = [evt.id, invoice.id, subscription.id];
    if (invoice.billing_reason === "subscription_update") {
      console.error(`invoice.paid: ${PLAN_CHANGE_UNGRANTED}`, ...ids);
      return { credits: 0 };
    }
    const paidCents = Number(invoice.amount_paid ?? 0);
    if (!PERIOD_REASONS.has(invoice.billing_reason)) {
      if (paidCents > 0) {
        console.error(
          `invoice.paid: billing_reason does not open a period; ${GRANT_WITHHELD}`,
          ...ids,
          invoice.billing_reason
        );
      }
      return { credits: 0 };
    }
    const bought = await planPaidBy(invoice, subscription);
    if (!bought) {
      console.error(`invoice.paid: no line for a plan in the catalog; ${GRANT_WITHHELD}`, ...ids);
      return { credits: 0 };
    }
    if (!(bought.dueCents > 0 && paidCents >= bought.dueCents)) {
      console.error(`invoice.paid: the payment does not cover the plan; ${GRANT_WITHHELD}`, ...ids);
      return { credits: 0 };
    }
    const { credits } = bought.plan;
    // Resolve the PaymentIntent NOW, while the invoice is in hand — at
    // refund time the charge carries no link back to it.
    const pi = await invoicePaymentIntent(invoice.id);
    if (!pi) {
      // The grant still happens (the buyer paid), but it will not be
      // refundable automatically. Same pinned phrase, so the one filter
      // covers it and a human can reconcile.
      console.error(
        `invoice.paid: no single paid payment_intent on the invoice, grant will not be auto-refundable; ${CLAWBACK_UNRECLAIMED}`,
        evt.id,
        invoice.id
      );
    }
    return {
      credits,
      legs: {
        // The receipt records the FULL grant, before any debt is taken from it:
        // a refund of this invoice claws back against what was granted.
        receiptLeg: receiptRowLeg(pi, member, credits, paidCents),
        markerLeg: grantMarkerLeg(invoice.id, member, evt.id, credits),
      },
    };
  }

  /**
   * Fulfill a paid subscription invoice: the period's credits (through the debt
   * split) and the subscription's current state, in one transaction. The switch
   * in index.mjs decides that invoice.paid, and not invoice.payment_succeeded,
   * is the one economic event per payment.
   *
   * The two halves have different sources on purpose. The credits come from the
   * plan THIS INVOICE paid for. The tier comes from what the subscription is now.
   * So a payment event delivered after a cancellation still grants what was
   * bought, and does not bring the plan back.
   */
  async function fulfillInvoicePaid(evt, obj) {
    const metadata = invoiceMetadata(obj);
    if (taggedOurs(metadata) === false) return; // another product's subscription
    const subId = invoiceSubscriptionId(obj);
    if (!subId) {
      // An invoice that says it came from a subscription but carries no
      // resolvable subscription id is a silently withheld credit grant: we
      // answer 200, Stripe treats the event as delivered and never retries,
      // and the buyer's balance never moves for that period. Leave evidence
      // in the log group instead of returning into the void.
      //
      // NOTE: this console.error does NOT by itself trip quantum-stripe-errors
      // (that alarm watches AWS/Lambda Errors, which counts FAILED
      // invocations) or quantum-stripe-5xx (this path still returns 200).
      // The metric filter on GRANT_WITHHELD in template.yaml is what turns it
      // into a page. Throwing here would trip both alarms, but it would
      // also make Stripe retry for days an invoice we can never handle, so
      // the retry storm buys nothing.
      if (looksSubscriptionInvoice(obj)) {
        console.error(
          `invoice.paid: no subscription id resolved on a subscription invoice; ${GRANT_WITHHELD}`,
          evt.id,
          obj.id,
          obj.billing_reason,
          obj.parent?.type
        );
      }
      return; // otherwise a genuine one-off invoice: nothing to grant
    }

    let grant; // worked out once: it depends on the invoice, not on the wallet row
    const { unattributed, result } = await withCurrentState(
      evt,
      subId,
      metadata?.userId,
      async ({ member, item, subscription, fields }) => {
        grant ??= await periodGrant(evt, obj, subscription, member);
        if (grant.credits > 0) {
          // Renewals garnish FULLY (founder decision 2026-08-17, issue #218): the
          // grant pays clawbackOwedCredits down to zero before anything becomes
          // spendable, the same rule top-ups follow.
          const split = splitDebt(item, grant.credits);
          const outcome = await applyOnce({ eventId: evt.id, sub: member, ...split, ...fields, ...grant.legs });
          if (outcome === CLAWBACK_RETRY) return outcome;
          if (outcome !== ALREADY_GRANTED) {
            return {
              sub: member,
              deltaCredits: split.deltaCredits,
              owedDelta: split.owedCredits,
              outcome: outcome ? "applied" : "replay",
            };
          }
        }
        // Nothing to add, or it was added before. The state is still worth
        // writing, but under an id of its own: using up the event's id here would
        // turn a withheld grant into a lost one, because resending the event
        // after the cause was fixed would read as a replay.
        const outcome = await applyOnce({ eventId: `${evt.id}#state`, sub: member, ...fields });
        if (outcome === CLAWBACK_RETRY) return outcome;
        if (grant.credits > 0) return { sub: member, deltaCredits: 0, owedDelta: 0, outcome: "already-granted" };
        return { sub: member, outcome: outcome ? "applied" : "replay" };
      }
    );
    if (unattributed) {
      // /checkout stamps the member id on every subscription it opens, so a paid
      // one without it cannot be credited to anybody by this handler.
      console.error(
        `invoice.paid: subscription carries no metadata.userId; ${GRANT_WITHHELD}`,
        evt.id,
        obj.id,
        subId
      );
    }
    return result;
  }

  return {
    fulfillCheckoutSession,
    fulfillInvoicePaid,
    syncSubscription,
    subscriptionStanding,
    grantThroughDebt,
    splitAgainstDebt,
    invoicePaymentIntent,
  };
}
