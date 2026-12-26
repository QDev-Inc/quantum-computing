// quantum-stripe-close-member: ends a member's Learn plan when they close their
// QDEV account.
//
// Closing an account happens on quantumdev.io, in another stack. That stack
// invokes this function directly and synchronously, by name, BEFORE it deletes
// anything. It is attached to no API and no schedule, so only an AWS caller with
// lambda:InvokeFunction on it can reach it.
//
//   in:   { "sub": "<cognito sub>" }
//   out:  { "ok": true, "cancelled": <number> }
//         { "ok": false, "error": "<short code>" }
//
// The caller treats anything but ok:true as "not closed", deletes nothing, and
// tells the member to try again. So ok:true is only ever said after a last look
// at Stripe that found nothing left to charge them, and everything short of that
// is an error the caller can repeat: running this twice cancels nothing twice.
// It throws only when it cannot start at all (no secret, or another stack's key).
//
// What it does NOT do, on purpose:
//   - refund, or bill for part of a month. The plan ends now.
//   - write the wallet. Stripe reports each cancellation to the webhook, which
//     records it the way it records every other one, member or no member.
//   - touch a subscription or a page of another QDEV product, or of another
//     member. The Stripe account may be shared.
//   - delete the wallet row or the receipts. They are the record of what was
//     paid (README, "When a member closes their account").
//
// Nothing here logs an email address or a key. Stripe puts both in the text of
// some errors, so an error's text is never logged, only its type and code.

import { setTimeout as sleep } from "node:timers/promises";
import { DynamoDBClient, GetItemCommand } from "@aws-sdk/client-dynamodb";
import Stripe from "stripe";
import { STRIPE_API_VERSION } from "./catalog.mjs";
import { idOf, sessionIsOurs, subscriptionIsOurs } from "./ownership.mjs";
import { assertKeyMatchesStack, loadSecret } from "./secret.mjs";
import { walletKey } from "./wallet-store.mjs";

/**
 * Pinned phrase for every answer that is not ok:true. The invocation SUCCEEDS,
 * so the function's Errors metric cannot see it; a metric filter in
 * template.yaml watches for this instead.
 */
export const MEMBER_NOT_CLOSED = "close-member: plan NOT ended";

/**
 * One request's time limit, and no retries inside the SDK: this module looks
 * again by itself, and has to answer before the caller gives up on it.
 * template.test.mjs pins this against the function's Timeout.
 */
export const CLOSE_CLIENT_OPTIONS = {
  apiVersion: STRIPE_API_VERSION,
  timeout: 3000,
  maxNetworkRetries: 0,
};

/**
 * The same for DynamoDB and Secrets Manager. An SDK with no deadline can outlast
 * the function, and a function that is killed answers nothing. Without
 * throwOnRequestTimeout the SDK only logs that the limit has passed, and waits on.
 */
export const AWS_CLIENT_OPTIONS = {
  maxAttempts: 2,
  requestHandler: { connectionTimeout: 1000, requestTimeout: 1500, throwOnRequestTimeout: true },
};

/** Nothing new is started with less than one request, and the answer, left to run. */
const RESERVE_MS = CLOSE_CLIENT_OPTIONS.timeout + 500;

/** For a caller that passes no Lambda context: the tests. */
const DEFAULT_BUDGET_MS = 9000;

const MAX_PASSES = 6;

/** Requests in flight at once, well under Stripe's limit for one account. */
const BATCH = 10;

/** These can never charge anyone again. */
const ENDED = new Set(["canceled", "incomplete_expired"]);

/** Stripe answers this for a customer or a subscription that no longer exists. */
const isGone = (err) => err?.code === "resource_missing";

const describeError = (err) => [err?.type ?? err?.name ?? "Error", err?.code, err?.requestId].filter(Boolean).join(" ");

class OutOfTime extends Error {}

export function createCloseMember({ stripe, ddb, tableName, pause = sleep }) {
  const refuse = (code, sub, detail = "") => {
    console.error(MEMBER_NOT_CLOSED, code, sub, detail);
    return { ok: false, error: code };
  };

  return async function closeMember(event, context) {
    const sub = event?.sub;
    if (typeof sub !== "string" || !/^[0-9A-Za-z-]{1,128}$/.test(sub)) return refuse("bad_request", "(no usable sub)");

    const stopAt = Date.now() + (context?.getRemainingTimeInMillis?.() ?? DEFAULT_BUDGET_MS) - RESERVE_MS;
    const checkTime = () => {
      if (Date.now() > stopAt) throw new OutOfTime();
    };

    let wallet;
    try {
      // Strongly consistent: the plan may have been bought a moment ago.
      const res = await ddb.send(
        new GetItemCommand({ TableName: tableName, Key: walletKey(sub), ConsistentRead: true })
      );
      wallet = res.Item;
    } catch (err) {
      return refuse("wallet_unavailable", sub, describeError(err));
    }
    // /checkout stores the customer before it opens a page. A customer whose id
    // never reached this row was therefore never offered one, and has no plan.
    const customer = wallet?.stripeCustomerId?.S;
    // The plan the wallet follows. Normally one of the customer's own; made by
    // hand in the Dashboard, it can sit on another customer.
    const followed = wallet?.subscriptionId?.S;
    if (!customer && !followed) return { ok: true, cancelled: 0 };

    const mine = (s) => subscriptionIsOurs(s) && !ENDED.has(s.status) && (s.metadata?.userId ?? sub) === sub;

    /** Every object a list endpoint has for this customer, past the first hundred. */
    async function all(resource, params) {
      if (!customer) return [];
      const found = [];
      for (;;) {
        checkTime();
        const page = await resource.list({ customer, limit: 100, ...params, ...(found.length ? { starting_after: found.at(-1).id } : {}) });
        found.push(...page.data);
        if (!page.has_more || page.data.length === 0) return found;
      }
    }
    const orNone = (err) => {
      // A deleted customer has no subscriptions and no pages: Stripe ended them.
      if (isGone(err)) return [];
      throw err;
    };

    const cancelled = new Set();
    /** What can still charge this member, asked of Stripe now. */
    async function look() {
      const [subscriptions, sessions, other] = await Promise.all([
        all(stripe.subscriptions, {}).catch(orNone),
        all(stripe.checkout.sessions, { status: "open" }).catch(orNone),
        followed && !cancelled.has(followed) ? stripe.subscriptions.retrieve(followed).catch(orNone) : [],
      ]);
      const live = new Map([...subscriptions, other].flat().filter(mine).map((s) => [s.id, s]));
      return {
        live: [...live.keys()].filter((id) => !cancelled.has(id)),
        open: sessions.filter((s) => s.status === "open" && sessionIsOurs(s)).map((s) => s.id),
      };
    }

    let lastError;
    /** Run `act` on every id, a batch at a time. One refusal does not stop the rest. */
    async function each(ids, act) {
      for (let i = 0; i < ids.length; i += BATCH) {
        checkTime();
        const results = await Promise.allSettled(ids.slice(i, i + BATCH).map(act));
        lastError = results.findLast((r) => r.status === "rejected")?.reason ?? lastError;
      }
    }

    try {
      for (let pass = 0; pass < MAX_PASSES; pass++) {
        if (pass > 1) await pause(200 * pass);
        checkTime();
        let found;
        try {
          found = await look();
        } catch (err) {
          if (err instanceof OutOfTime) throw err;
          lastError = err;
          continue;
        }
        if (found.live.length === 0 && found.open.length === 0) return { ok: true, cancelled: cancelled.size };
        // Pages first. One left open could be paid after the plan is gone, and a
        // page that is paid while this runs makes a plan the next look finds. A
        // refusal here means the page was just paid or closed: look again.
        await each(found.open, (id) => stripe.checkout.sessions.expire(id));
        await each(found.live, async (id) => {
          try {
            await stripe.subscriptions.cancel(id, { invoice_now: false, prorate: false });
          } catch (err) {
            // It was live a moment ago and is not there now, so it has ended.
            if (!isGone(err)) throw err;
          }
          cancelled.add(id);
        });
      }
    } catch (err) {
      if (!(err instanceof OutOfTime)) throw err;
      return refuse("out_of_time", sub, `${cancelled.size} cancelled so far; ${describeError(lastError)}`);
    }
    return refuse("stripe_unavailable", sub, `${cancelled.size} cancelled so far; ${describeError(lastError)}`);
  };
}

// Built for every invocation, unlike index.mjs. Accounts are closed rarely, and
// reading the secret each time means a new key is used at once: nothing here has
// to be restarted when the function key is replaced.
export const handler = async (event, context) => {
  const { secretKey } = await loadSecret(process.env.SECRET_ID, AWS_CLIENT_OPTIONS);
  assertKeyMatchesStack(secretKey, process.env.STACK_PREFIX);
  return createCloseMember({
    stripe: new Stripe(secretKey, CLOSE_CLIENT_OPTIONS),
    ddb: new DynamoDBClient(AWS_CLIENT_OPTIONS),
    tableName: process.env.TABLE_NAME,
  })(event, context);
};
