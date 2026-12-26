// A member's subscription from first payment to the end, driven through the real
// handler against a stateful wallet and a Stripe that moves on between
// deliveries. Stripe promises neither order nor single delivery, so the claim
// under test is always the same: whatever arrives, however often, the wallet
// ends up saying what is true, and each payment adds its credits once.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createHandlerCore,
  CATALOG,
  CLAWBACK_UNRECLAIMED,
  GRANT_WITHHELD,
  PLAN_CHANGE_UNGRANTED,
  PRODUCT_METADATA,
  SUBSCRIPTION_REVIEW,
} from "./index.mjs";
import { ledgerDdb, racing } from "./__fixtures__/ledger-ddb.mjs";
import { captureConsoleError } from "./__fixtures__/console.mjs";
import {
  fakeStripe,
  paidInvoice,
  PERIOD_END,
  planLine,
  subscription,
  subscriptionSession,
} from "./__fixtures__/stripe.mjs";

const PLUS = CATALOG.ql_plus_monthly.credits;
const PRO = CATALOG.ql_pro_monthly.credits;

/** One deployment: a wallet table, a Stripe account, and a way to deliver to it. */
function world({ ddb = ledgerDdb(), ...stripeOver } = {}) {
  const stripe = fakeStripe(stripeOver);
  let next;
  stripe.webhooks = { constructEventAsync: async () => next };
  const core = createHandlerCore({
    stripe,
    ddb,
    tableName: "wallets",
    webhookSecret: "whsec_test",
    siteOrigin: "https://learn.example",
  });
  const errors = [];
  async function send(type, object, id = `evt_${type}`) {
    // Each delivery is verified before the next is set, so concurrent sends each
    // see their own event.
    const evt = { id, type, data: { object: structuredClone(object) } };
    next = evt;
    const pending = core({
      requestContext: { http: { method: "POST", path: "/webhook" } },
      headers: { "stripe-signature": "sig" },
      body: "{}",
    });
    return pending;
  }
  async function deliver(...args) {
    let res;
    errors.push(...(await captureConsoleError(async () => (res = await send(...args)))).map((l) => l.join(" ")));
    return res.statusCode;
  }
  const wallet = (member = "user-9") => {
    const w = ddb.wallet(member);
    return {
      tier: w?.tier?.S,
      status: w?.subscriptionStatus?.S,
      credits: Number(w?.credits?.N ?? 0),
      id: w?.subscriptionId?.S,
    };
  };
  return { ddb, stripe, send, deliver, wallet, errors };
}

const UPDATED = "customer.subscription.updated";
const DELETED = "customer.subscription.deleted";
const COMPLETED = "checkout.session.completed";
const PAID = "invoice.paid";

function permutations(list) {
  if (list.length < 2) return [list];
  return list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
}

// ---- order -------------------------------------------------------------------

const firstPurchase = () => [
  // The update Stripe sent while the first payment was still going through: by
  // the time it arrives, whenever that is, its contents are out of date.
  [UPDATED, subscription({ status: "incomplete" })],
  [COMPLETED, subscriptionSession()],
  [PAID, paidInvoice({ billing_reason: "subscription_create" })],
];
const BOUGHT = { tier: "plus", status: "active", credits: PLUS, id: "sub_1" };

test("the three events of a first purchase end in the same wallet in every order", async () => {
  for (const order of permutations(firstPurchase())) {
    const w = world();
    for (const [type, object] of order) assert.equal(await w.deliver(type, object), 200);
    assert.deepEqual(w.wallet(), BOUGHT, order.map(([t]) => t).join(" -> "));
    assert.equal(w.ddb.wallet("user-9").currentPeriodEnd.N, String(PERIOD_END));
    assert.deepEqual(w.errors, []);
  }
});

test("and when all three are handled at once, in every starting order", async () => {
  for (const order of permutations(firstPurchase())) {
    const w = world();
    const results = await Promise.all(order.map(([type, object]) => w.send(type, object)));
    assert.deepEqual(results.map((r) => r.statusCode), [200, 200, 200]);
    assert.deepEqual(w.wallet(), BOUGHT, order.map(([t]) => t).join(" + "));
  }
});

test("a purchase cancelled before its events arrive keeps the credits paid for and never the plan", async () => {
  const events = [...firstPurchase(), [DELETED, subscription({ status: "canceled" })]];
  for (const order of permutations(events)) {
    const w = world({ subscriptions: [subscription({ status: "canceled" })] });
    for (const [type, object] of order) assert.equal(await w.deliver(type, object), 200);
    assert.deepEqual(
      w.wallet(),
      { tier: "free", status: "canceled", credits: PLUS, id: "sub_1" },
      order.map(([t]) => t).join(" -> ")
    );
  }
});

test("an answer from Stripe that another delivery has overtaken is thrown away and asked for again", async () => {
  // This delivery reads "active" and is about to write it. Before it can, the
  // cancellation is delivered and written in full.
  const other = world();
  const ddb = racing(other.ddb, (store) => {
    store.set("WALLET#user-9", {
      pk: { S: "WALLET#user-9" },
      tier: { S: "free" },
      subscriptionStatus: { S: "canceled" },
      subscriptionId: { S: "sub_1" },
      subscriptionRev: { N: "1" },
    });
    w.stripe.subs.set("sub_1", subscription({ status: "canceled" }));
  });
  const w = world({ ddb });
  assert.equal(await w.deliver(UPDATED, subscription()), 200);
  assert.deepEqual(w.wallet(), { tier: "free", status: "canceled", credits: 0, id: "sub_1" });
  assert.equal(w.stripe.calls.subsRetrieve.length, 2);
});

test("a late event does not revive a subscription cancelled since", async () => {
  for (const [type, object] of firstPurchase()) {
    const w = world();
    for (const [t, o] of firstPurchase()) await w.deliver(t, o);
    w.stripe.subs.set("sub_1", subscription({ status: "canceled" }));
    await w.deliver(DELETED, subscription({ status: "canceled" }));
    const before = w.wallet();
    assert.equal(before.tier, "free");
    await w.deliver(type, object, "evt_late");
    assert.deepEqual(w.wallet(), before, type);
  }
});

// ---- once --------------------------------------------------------------------

test("a second event id for the same invoice adds nothing and leaves the receipt alone", async () => {
  const w = world();
  await w.deliver(PAID, paidInvoice(), "evt_a");
  assert.equal(w.wallet().credits, PLUS);
  const charge = { id: "ch_1", payment_intent: "pi_renewal", amount: 1900, amount_refunded: 1900 };
  await w.deliver("charge.refunded", charge, "evt_refund");
  assert.equal(w.wallet().credits, 0, "the refund finds the receipt");
  const receipt = structuredClone(w.ddb.receipt("pi_renewal"));

  assert.equal(await w.deliver(PAID, paidInvoice(), "evt_b"), 200);
  assert.equal(w.wallet().credits, 0, "the refunded credits do not come back");
  assert.deepEqual(w.ddb.receipt("pi_renewal"), receipt, "refundedCredits must not return to zero");
  await w.deliver("charge.refunded", charge, "evt_refund_again");
  assert.equal(w.wallet().credits, 0);
  assert.deepEqual(w.errors, []);
});

test("a second event id for the same top-up session adds nothing", async () => {
  const w = world();
  const session = {
    id: "cs_topup",
    mode: "payment",
    payment_status: "paid",
    payment_intent: "pi_t",
    client_reference_id: "user-9",
    amount_total: 2000,
    metadata: { ...PRODUCT_METADATA, credits: "2000" },
  };
  await w.deliver(COMPLETED, session, "evt_a");
  await w.deliver("checkout.session.async_payment_succeeded", session, "evt_b");
  assert.equal(w.wallet().credits, 2000);
  assert.equal(w.ddb.grant("cs_topup").eventId.S, "evt_a");
});

test("a grant that failed leaves no marker, so Stripe's retry still lands", async () => {
  const ddb = racing(ledgerDdb(), () => {
    throw new Error("ProvisionedThroughputExceeded");
  });
  const w = world({ ddb });
  assert.equal(await w.deliver(PAID, paidInvoice(), "evt_a"), 500, "Stripe must retry");
  assert.equal(w.ddb.store.size, 0, "nothing was half written");
  assert.equal(await w.deliver(PAID, paidInvoice(), "evt_a"), 200);
  assert.equal(w.wallet().credits, PLUS);
});

test("a withheld grant can still be made by resending the same event once the cause is fixed", async () => {
  const unnamed = subscription({
    items: { data: [{ current_period_end: PERIOD_END, price: { id: "price_ql_plus_monthly", lookup_key: null } }] },
  });
  const w = world({ subscriptions: [unnamed], prices: { price_ql_plus_monthly: { lookup_key: null } } });
  assert.equal(await w.deliver(PAID, paidInvoice(), "evt_a"), 200);
  assert.equal(w.wallet().credits, 0);
  assert.ok(w.errors.some((e) => e.includes(GRANT_WITHHELD)));
  assert.equal(w.ddb.grant("in_1"), undefined);

  w.stripe.subs.set("sub_1", subscription());
  assert.equal(await w.deliver(PAID, paidInvoice(), "evt_a"), 200);
  assert.deepEqual(w.wallet(), BOUGHT);
});

test("two deliveries of one invoice at the same moment add its credits once, debt or no debt", async () => {
  for (const owed of [0, 800]) {
    const ddb = ledgerDdb({ "WALLET#user-9": { pk: { S: "WALLET#user-9" }, clawbackOwedCredits: { N: String(owed) } } });
    const w = world({ ddb });
    const res = await Promise.all([w.send(PAID, paidInvoice(), "evt_a"), w.send(PAID, paidInvoice(), "evt_b")]);
    assert.deepEqual(res.map((r) => r.statusCode), [200, 200]);
    assert.equal(w.wallet().credits, PLUS - owed);
    assert.equal(w.ddb.wallet("user-9").clawbackOwedCredits.N, "0");
  }
});

test("a Stripe read that fails while granting is retried, so a later refund still finds the receipt", async () => {
  const w = world();
  const retrieve = w.stripe.invoices.retrieve;
  w.stripe.invoices.retrieve = async () => {
    throw Object.assign(new Error("timeout"), { type: "StripeConnectionError" });
  };
  assert.equal(await w.deliver(PAID, paidInvoice(), "evt_a"), 500, "Stripe must deliver it again");
  assert.equal(w.ddb.store.size, 0, "nothing was written, so nothing is used up");
  w.stripe.invoices.retrieve = retrieve;
  assert.equal(await w.deliver(PAID, paidInvoice(), "evt_a"), 200);
  assert.equal(w.wallet().credits, PLUS);
  await w.deliver("charge.refunded", { id: "ch_1", payment_intent: "pi_renewal", amount: 1900, amount_refunded: 1900 });
  assert.equal(w.wallet().credits, 0);
});

test("a burst of events for one member is absorbed without a single failure", async () => {
  const w = world();
  const events = [...firstPurchase(), ...["a", "b", "c", "d"].map((n) => [UPDATED, subscription(), `evt_${n}`])];
  const res = await Promise.all(events.map((e) => w.send(...e)));
  assert.deepEqual(res.map((r) => r.statusCode), events.map(() => 200));
  assert.deepEqual(w.wallet(), BOUGHT);
});

// ---- the payment behind an invoice -----------------------------------------------

test("the receipt is filed under the payment that was paid, not one that was cancelled", async () => {
  const entry = (pi, status) => ({ status, payment: { payment_intent: pi } });
  const w = world({ payments: [entry("pi_dead", "canceled"), entry("pi_open", "open"), entry("pi_real", "paid")] });
  await w.deliver(PAID, paidInvoice());
  assert.deepEqual(w.errors, []);
  await w.deliver("charge.refunded", { id: "ch_1", payment_intent: "pi_real", amount: 1900, amount_refunded: 1900 });
  assert.equal(w.wallet().credits, 0);
});

test("an invoice with no paid entry, or two of them, grants with no receipt and says so once", async () => {
  const entry = (pi, status) => ({ status, payment: { payment_intent: pi } });
  for (const payments of [[entry("pi_a", "canceled")], [entry("pi_a", "paid"), entry("pi_b", "paid")]]) {
    const w = world({ payments });
    await w.deliver(PAID, paidInvoice());
    assert.equal(w.wallet().credits, PLUS);
    // A receipt under one of two payments would take back the whole grant when
    // only that part of the money is refunded.
    assert.equal(w.ddb.receipt("pi_a"), undefined);
    assert.equal(w.errors.length, 1);
    assert.ok(w.errors[0].includes(CLAWBACK_UNRECLAIMED));
  }
});

// ---- a dispute's money coming back ---------------------------------------------------

/** A Plus invoice, part refunded, then disputed in full. */
async function refundedThenDisputed(refundCents) {
  const w = world();
  await w.deliver(PAID, paidInvoice());
  if (refundCents) {
    await w.deliver("charge.refunded", { id: "ch_1", payment_intent: "pi_renewal", amount: 1900, amount_refunded: refundCents });
  }
  await w.deliver("charge.dispute.funds_withdrawn", { id: "dp_1", payment_intent: "pi_renewal", amount: 1900 });
  return w;
}
const reinstated = (status, amounts) => ({
  id: "dp_1",
  payment_intent: "pi_renewal",
  amount: 1900,
  status,
  ...(amounts && { balance_transactions: amounts.map((amount) => ({ amount, currency: "usd", net: amount - 1500 })) }),
});
const owedBy = (w) => Number(w.ddb.wallet("user-9").clawbackOwedCredits?.N ?? 0);

test("a lost dispute that returns only the part already refunded gives back only that part", async () => {
  const w = await refundedThenDisputed(950);
  assert.deepEqual([w.wallet().credits, owedBy(w)], [0, 950]);
  await w.deliver("charge.dispute.funds_reinstated", reinstated("lost", [-1900, 950]));
  // The member has all $19 back, so none of the 1,900 credits are left and nothing is owed.
  assert.deepEqual([w.wallet().credits, owedBy(w)], [0, 0]);
  assert.deepEqual(w.errors, []);
});

test("a won dispute gives everything back, whether or not Stripe lists the movements", async () => {
  for (const amounts of [[-1900, 1900], [-1900], undefined]) {
    const w = await refundedThenDisputed(0);
    assert.equal(w.wallet().credits, 0);
    await w.deliver("charge.dispute.funds_reinstated", reinstated("won", amounts));
    assert.deepEqual([w.wallet().credits, owedBy(w)], [PLUS, 0]);
    assert.deepEqual(w.errors, []);
  }
});

test("a lost dispute whose returned amount cannot be read moves nothing and asks for a person", async () => {
  const w = await refundedThenDisputed(950);
  await w.deliver("charge.dispute.funds_reinstated", reinstated("lost"));
  assert.deepEqual([w.wallet().credits, owedBy(w)], [0, 950]);
  assert.equal(w.errors.length, 1);
  assert.ok(w.errors[0].includes(CLAWBACK_UNRECLAIMED));
});

// ---- what a paid invoice is worth ----------------------------------------------

test("a renewal adds another period's credits", async () => {
  const w = world();
  await w.deliver(PAID, paidInvoice({ id: "in_1", billing_reason: "subscription_create" }), "evt_1");
  await w.deliver(PAID, paidInvoice({ id: "in_2" }), "evt_2");
  assert.equal(w.wallet().credits, 2 * PLUS);
});

test("a plan-change invoice moves the tier, adds no credits, and says so in its own words", async () => {
  const w = world({ subscriptions: [subscription({ lookupKey: "ql_pro_monthly" })] });
  await w.deliver(
    PAID,
    paidInvoice({
      billing_reason: "subscription_update",
      amount_paid: 2000,
      lines: {
        data: [
          planLine("ql_plus_monthly", { proration: true, amount: -950 }),
          planLine("ql_pro_monthly", { proration: true, amount: 2950 }),
        ],
      },
    })
  );
  assert.equal(w.wallet().tier, "pro");
  assert.equal(w.wallet().credits, 0);
  assert.equal(w.errors.length, 1);
  assert.ok(w.errors[0].includes(PLAN_CHANGE_UNGRANTED));
  assert.equal(w.errors[0].includes(GRANT_WITHHELD), false, "one alarm each");
});

test("after a plan change the next renewal grants the new plan, with nothing rewritten in Stripe", async () => {
  for (const [from, to, tier, credits] of [
    ["ql_plus_monthly", "ql_pro_monthly", "pro", PRO],
    ["ql_pro_monthly", "ql_plus_monthly", "plus", PLUS],
  ]) {
    // The stamp an older checkout left behind, which must be ignored.
    const metadata = { ...PRODUCT_METADATA, userId: "user-9", tier: CATALOG[from].tier, credits: String(CATALOG[from].credits) };
    const w = world({ subscriptions: [subscription({ lookupKey: from, metadata })] });
    await w.deliver(UPDATED, subscription());
    w.stripe.subs.set("sub_1", subscription({ lookupKey: to, metadata }));
    await w.deliver(UPDATED, subscription(), "evt_change");
    assert.equal(w.wallet().tier, tier, `${from} -> ${to}`);
    await w.deliver(PAID, paidInvoice({ lookupKey: to }));
    assert.equal(w.wallet().credits, credits);
    assert.deepEqual(w.errors, []);
  }
});

test("an invoice delivered after a plan change grants the plan it paid for", async () => {
  const w = world({ subscriptions: [subscription({ lookupKey: "ql_pro_monthly" })] });
  await w.deliver(PAID, paidInvoice({ lookupKey: "ql_plus_monthly" }));
  assert.equal(w.wallet().credits, PLUS, "Plus money buys the Plus grant");
  assert.equal(w.wallet().tier, "pro", "and the tier is what they are on now");
  assert.deepEqual(w.stripe.calls.pricesRetrieve, ["price_ql_plus_monthly"]);
});

test("a renewal carrying a proration beside the plan grants the plan once", async () => {
  const w = world();
  await w.deliver(
    PAID,
    paidInvoice({ amount_paid: 2200, lines: { data: [planLine("ql_pro_monthly", { proration: true, amount: 300 }), planLine()] } })
  );
  assert.equal(w.wallet().credits, PLUS);
});

test("money that does not cover the plan adds no credits: nothing paid, balance used, or a full discount", async () => {
  const discounted = planLine("ql_plus_monthly", { discount_amounts: [{ amount: 1900 }] });
  for (const [name, over] of [
    ["a zero invoice", { amount_paid: 0, lines: { data: [planLine("ql_plus_monthly", { amount: 0 })] } }],
    ["paid from the customer balance", { amount_paid: 0 }],
    ["paid in part", { amount_paid: 500 }],
    ["discounted to nothing", { amount_paid: 0, lines: { data: [discounted] } }],
    ["no plan on it", { lines: { data: [planLine("ql_plus_monthly", { proration: true })] } }],
  ]) {
    const w = world();
    await w.deliver(PAID, paidInvoice(over));
    assert.deepEqual(w.wallet(), { ...BOUGHT, credits: 0 }, name);
    assert.equal(w.errors.length, 1, name);
    assert.ok(w.errors[0].includes(GRANT_WITHHELD), name);
    assert.equal(w.ddb.grant("in_1"), undefined, name);
  }
});

test("tax on top, or a part discount, does not get in the way of a grant", async () => {
  for (const over of [
    { amount_paid: 2057 },
    { amount_paid: 1400, lines: { data: [planLine("ql_plus_monthly", { discount_amounts: [{ amount: 500 }] })] } },
  ]) {
    const w = world();
    await w.deliver(PAID, paidInvoice(over));
    assert.equal(w.wallet().credits, PLUS);
    assert.deepEqual(w.errors, []);
  }
});

test("any other billing reason adds nothing, and alarms only when money came in", async () => {
  for (const [amount_paid, lines] of [[1900, 1], [0, 0]]) {
    const w = world();
    await w.deliver(PAID, paidInvoice({ billing_reason: "subscription_threshold", amount_paid }));
    assert.equal(w.wallet().credits, 0);
    assert.equal(w.errors.filter((e) => e.includes(GRANT_WITHHELD)).length, lines);
  }
});

// ---- status -----------------------------------------------------------------

test("each Stripe status maps to one tier", async () => {
  for (const [status, tier] of Object.entries({
    active: "plus",
    trialing: "plus",
    past_due: "plus",
    unpaid: "free",
    paused: "free",
    incomplete: "free",
    incomplete_expired: "free",
    canceled: "free",
  })) {
    const w = world({ subscriptions: [subscription({ status })] });
    await w.deliver(UPDATED, subscription());
    assert.deepEqual(w.wallet(), { tier, status, credits: 0, id: "sub_1" });
    const ended = status === "canceled" || status === "incomplete_expired";
    assert.deepEqual(w.ddb.wallet("user-9").currentPeriodEnd, ended ? { NULL: true } : { N: String(PERIOD_END) }, status);
  }
});

test("a pending cancellation is recorded however Stripe expresses it, and undone when it is", async () => {
  const w = world();
  const pending = async (over, id) => {
    w.stripe.subs.set("sub_1", subscription(over));
    await w.deliver(UPDATED, subscription(), id);
    assert.equal(w.wallet().tier, "plus", "still paid up");
    return w.ddb.wallet("user-9").cancelAtPeriodEnd.BOOL;
  };
  assert.equal(await pending({ cancel_at_period_end: true, cancel_at: PERIOD_END }, "e1"), true);
  assert.equal(await pending({}, "e2"), false, "the member changed their mind");
  assert.equal(await pending({ cancel_at: PERIOD_END }, "e3"), true, "a date, with no flag");
  assert.equal(await pending({ cancel_at: PERIOD_END + 86400 }, "e4"), false, "a later date is another matter");
});

test("the period end is read from the item, or from the older top-level field", async () => {
  const old = subscription({ current_period_end: PERIOD_END + 7 });
  delete old.items.data[0].current_period_end;
  const w = world({ subscriptions: [old] });
  await w.deliver(UPDATED, subscription());
  assert.equal(w.ddb.wallet("user-9").currentPeriodEnd.N, String(PERIOD_END + 7));
});

// ---- more than one subscription ---------------------------------------------------

test("cancelling one of two leaves the member on the one still being paid for", async () => {
  const w = world({
    subscriptions: [subscription({ status: "canceled" }), subscription({ id: "sub_2", lookupKey: "ql_pro_monthly", created: 2 })],
  });
  await w.deliver(DELETED, subscription({ status: "canceled" }));
  assert.deepEqual(w.wallet(), { tier: "pro", status: "active", credits: 0, id: "sub_2" });
  assert.deepEqual(w.errors, []);
});

test("a late event about an old subscription does not displace the current one", async () => {
  const w = world({ subscriptions: [subscription({ id: "sub_2", lookupKey: "ql_pro_monthly", created: 2 })] });
  await w.deliver(UPDATED, subscription({ id: "sub_2" }), "evt_2");
  w.stripe.subs.set("sub_1", subscription({ status: "canceled" }));
  await w.deliver(DELETED, subscription({ status: "canceled" }), "evt_1");
  assert.deepEqual(w.wallet(), { tier: "pro", status: "active", credits: 0, id: "sub_2" });
});

test("a member paying for two at once gets the better plan, both grants, and somebody's attention", async () => {
  const w = world({ subscriptions: [subscription({ lookupKey: "ql_pro_monthly" })] });
  await w.deliver(PAID, paidInvoice({ lookupKey: "ql_pro_monthly" }), "evt_1");
  assert.deepEqual(w.errors, []);
  w.stripe.subs.set("sub_2", subscription({ id: "sub_2", created: 2 }));
  await w.deliver(PAID, paidInvoice({ id: "in_2", sub: "sub_2" }), "evt_2");
  assert.deepEqual(w.wallet(), { tier: "pro", status: "active", credits: PRO + PLUS, id: "sub_1" });
  assert.equal(w.errors.length, 1);
  assert.ok(w.errors[0].includes(SUBSCRIPTION_REVIEW));
});

test("somebody else's subscription, or another product's, on the same customer is never counted", async () => {
  const w = world({
    subscriptions: [
      subscription({ status: "canceled" }),
      subscription({ id: "sub_shop", metadata: { product: "shop", userId: "user-9" } }),
      subscription({ id: "sub_friend", userId: "user-10" }),
    ],
  });
  await w.deliver(DELETED, subscription({ status: "canceled" }));
  assert.equal(w.wallet().tier, "free");
});

test("a customer deleted in Stripe still loses the plan instead of failing for days", async () => {
  const w = world({ subscriptions: [subscription({ status: "canceled" })] });
  w.stripe.subscriptions.list = async () => {
    throw Object.assign(new Error("No such customer"), { code: "resource_missing" });
  };
  assert.equal(await w.deliver(DELETED, subscription({ status: "canceled" })), 200);
  assert.equal(w.wallet().tier, "free");

  w.stripe.subscriptions.list = async () => {
    throw new Error("Stripe is down");
  };
  assert.equal(await w.deliver(DELETED, subscription({ status: "canceled" }), "evt_other"), 500, "any other failure is retried");
});

// ---- whose event it is ---------------------------------------------------------------

test("events for another product on the account pass through without a write or a word", async () => {
  const theirs = { product: "shop" };
  const foreign = subscription({
    metadata: theirs,
    items: { data: [{ price: { id: "price_shop", lookup_key: "shop_box" } }] },
  });
  const pi = { id: "pi_x", metadata: theirs, customer: null };
  for (const [type, object] of [
    [UPDATED, foreign],
    [DELETED, foreign],
    [PAID, paidInvoice({ parent: { type: "subscription_details", subscription_details: { subscription: "sub_1", metadata: theirs } } })],
    // The snapshot can be empty; the subscription itself then answers.
    [PAID, paidInvoice({ parent: { type: "subscription_details", subscription_details: { subscription: "sub_1" } } })],
    [COMPLETED, { id: "cs_x", mode: "payment", payment_status: "paid", metadata: theirs }],
    [COMPLETED, { id: "cs_x", mode: "payment", payment_status: "paid", metadata: {} }],
    [COMPLETED, { id: "cs_x", mode: "subscription", payment_status: "paid", subscription: "sub_1", metadata: {} }],
    ["checkout.session.async_payment_succeeded", { id: "cs_x", mode: "payment", payment_status: "paid", metadata: {} }],
    ["checkout.session.async_payment_failed", { id: "cs_x", mode: "payment", payment_status: "unpaid", metadata: {} }],
    ["charge.refunded", { id: "ch_x", amount: 100, amount_refunded: 100, payment_intent: "pi_x", metadata: theirs }],
    ["charge.refunded", { id: "ch_x", amount: 100, amount_refunded: 100, payment_intent: "pi_x", metadata: {} }],
    ["charge.dispute.funds_withdrawn", { id: "dp_x", amount: 100, payment_intent: "pi_x", metadata: {} }],
    ["charge.dispute.funds_reinstated", { id: "dp_x", amount: 100, payment_intent: "pi_x", metadata: {} }],
    ["charge.failed", { id: "ch_x", payment_intent: "pi_x", metadata: {} }],
  ]) {
    const w = world({ subscriptions: [foreign] });
    w.stripe.paymentIntents = { retrieve: async () => pi };
    assert.equal(await w.deliver(type, object), 200, type);
    assert.deepEqual(w.errors, [], `${type} must not alarm`);
    assert.equal(w.ddb.store.size, 0, `${type} must not write`);
  }
});

test("an object tagged ours that names no member still alarms", async () => {
  const anonymous = subscription({ metadata: PRODUCT_METADATA });
  for (const [type, object, phrase] of [
    [UPDATED, anonymous, SUBSCRIPTION_REVIEW],
    [DELETED, anonymous, SUBSCRIPTION_REVIEW],
    [PAID, paidInvoice({ parent: { type: "subscription_details", subscription_details: { subscription: "sub_1", metadata: PRODUCT_METADATA } } }), GRANT_WITHHELD],
    [COMPLETED, { id: "cs_x", mode: "payment", payment_status: "paid", metadata: PRODUCT_METADATA }, GRANT_WITHHELD],
    [COMPLETED, subscriptionSession({ sub: null }), SUBSCRIPTION_REVIEW],
    ["charge.refunded", { id: "ch_x", amount: 100, amount_refunded: 100, payment_intent: "pi_x", metadata: PRODUCT_METADATA }, CLAWBACK_UNRECLAIMED],
  ]) {
    const w = world({ subscriptions: [anonymous] });
    assert.equal(await w.deliver(type, object), 200, type);
    assert.equal(w.errors.length, 1, type);
    assert.ok(w.errors[0].includes(phrase), type);
    assert.equal(w.ddb.store.size, 0, type);
  }
});

test("an untagged subscription on one of our prices is ours", async () => {
  // Made by hand in the Dashboard, or by a script that does not write the tag.
  const w = world({ subscriptions: [subscription({ metadata: { userId: "user-9" } })] });
  const invoice = paidInvoice({ parent: { type: "subscription_details", subscription_details: { subscription: "sub_1", metadata: {} } } });
  await w.deliver(PAID, invoice);
  assert.deepEqual(w.wallet(), BOUGHT);
});

test("a refund with no receipt is traced through the payment and its customer, and doubt alarms", async () => {
  const refund = { id: "ch_1", amount: 100, amount_refunded: 100, payment_intent: "pi_lost", metadata: {} };
  for (const [name, retrieve, alarms] of [
    ["our customer", async () => ({ metadata: {}, customer: { metadata: PRODUCT_METADATA } }), 1],
    ["our payment", async () => ({ metadata: PRODUCT_METADATA, customer: null }), 1],
    ["a deleted customer", async () => ({ metadata: {}, customer: { id: "cus_1", deleted: true } }), 1],
    ["Stripe does not answer", async () => { throw new Error("timeout"); }, 1],
    ["nobody of ours", async () => ({ metadata: {}, customer: { metadata: {} } }), 0],
  ]) {
    const w = world();
    w.stripe.paymentIntents = { retrieve };
    await w.deliver("charge.refunded", refund);
    assert.equal(w.errors.filter((e) => e.includes(CLAWBACK_UNRECLAIMED)).length, alarms, name);
  }
});
