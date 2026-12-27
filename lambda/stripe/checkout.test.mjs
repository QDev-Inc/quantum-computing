// Opening Checkout, against a Stripe that behaves like one: sessions stay open
// until they are paid or expired, and an idempotency key replays its first
// answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandlerCore } from "./index.mjs";
import { ledgerDdb } from "./__fixtures__/ledger-ddb.mjs";
import { subscription } from "./__fixtures__/stripe.mjs";

const ORIGIN = "https://learn.example";
const PLUS = { lookupKey: "ql_plus_monthly" };
const PRO = { lookupKey: "ql_pro_monthly" };

function stripeWith({ subscriptions = [] } = {}) {
  const sessions = [];
  const customers = [];
  const byKey = new Map();
  const portal = [];
  /** Run `make` once per key; a second request with the key gets the first answer. */
  const idempotent = (key, make) => {
    if (!key) return make();
    if (!byKey.has(key)) byKey.set(key, make());
    return byKey.get(key);
  };
  return {
    sessions,
    customers,
    portal,
    keys: byKey,
    prices: { list: async ({ lookup_keys: [k] }) => ({ data: [{ id: `price_${k}` }] }) },
    subscriptions: { list: async () => ({ data: subscriptions }) },
    checkout: {
      sessions: {
        list: async ({ customer }) => ({ data: structuredClone(sessions.filter((s) => s.customer === customer)).reverse() }),
        expire: async (id) => {
          const s = sessions.find((x) => x.id === id);
          if (s.status !== "open") throw new Error("only an open session can be expired");
          s.status = "expired";
          // Closing the page cancels the subscription a declined card left behind.
          for (const sub of subscriptions) if (sub.latest_session === id) sub.status = "incomplete_expired";
        },
        create: async (params, opts) =>
          idempotent(opts?.idempotencyKey, () => {
            const id = `cs_${sessions.length + 1}`;
            const s = {
              ...params,
              id,
              url: `https://pay/${id}`,
              status: "open",
              created: Math.floor(Date.now() / 1000),
              expires_at: Date.now() / 1000 + 86400,
            };
            sessions.push(s);
            return s;
          }),
      },
    },
    billingPortal: { sessions: { create: async (p) => (portal.push(p), { url: "https://portal" }) } },
  };
}

function shop({ stripe = stripeWith(), row = { stripeCustomerId: { S: "cus_1" } }, ...options } = {}) {
  const ddb = ledgerDdb(row ? { "WALLET#user-1": { pk: { S: "WALLET#user-1" }, ...row } } : {});
  // customers.create, beside the array of what it made.
  const made = stripe.customers;
  const client = {
    ...stripe,
    customers: {
      create: async (params, opts) => {
        const key = opts?.idempotencyKey;
        if (key && stripe.keys.has(key)) return stripe.keys.get(key);
        const c = { id: `cus_new${made.length + 1}`, ...params };
        made.push(c);
        if (key) stripe.keys.set(key, c);
        return c;
      },
    },
  };
  const core = createHandlerCore({ stripe: client, ddb, tableName: "wallets", webhookSecret: "x", siteOrigin: ORIGIN, ...options });
  const post = async (path, body) => {
    const res = await core({
      requestContext: {
        http: { method: "POST", path },
        authorizer: { jwt: { claims: { sub: "user-1", email: "a@b.co" } } },
      },
      headers: {},
      body: JSON.stringify(body ?? {}),
    });
    return { status: res.statusCode, ...JSON.parse(res.body) };
  };
  return { stripe, client, ddb, buy: (body) => post("/checkout", body), portal: () => post("/portal") };
}

const open = (stripe) => stripe.sessions.filter((s) => s.status === "open");

// ---- one subscription ------------------------------------------------------------

test("a member with a subscription that can still charge them is refused, and no session is made", async () => {
  for (const status of ["active", "trialing", "past_due", "unpaid", "paused", "incomplete"]) {
    const stripe = stripeWith({ subscriptions: [subscription({ status })] });
    assert.deepEqual(await shop({ stripe }).buy(PLUS), { status: 409, error: "already_subscribed" }, status);
    assert.equal(stripe.sessions.length, 0, status);
  }
});

test("an ended subscription, or another product's, does not stand in the way", async () => {
  for (const s of [
    subscription({ status: "canceled" }),
    subscription({ status: "incomplete_expired" }),
    subscription({ metadata: { product: "shop" } }),
  ]) {
    assert.equal((await shop({ stripe: stripeWith({ subscriptions: [s] }) }).buy(PLUS)).status, 200);
  }
});

test("a subscriber can still buy a top-up", async () => {
  const stripe = stripeWith({ subscriptions: [subscription()] });
  const { buy } = shop({ stripe, row: { stripeCustomerId: { S: "cus_1" }, tier: { S: "plus" } } });
  assert.equal((await buy({ lookupKey: "ql_credits_2000" })).status, 200);
  assert.equal((await buy({ amountUsd: 20 })).status, 200);
});

/** Hold the clock still: the key changes every two minutes, and a run can straddle that. */
const freezeClock = (t) => t.mock.method(Date, "now", () => 1_790_000_000_000);

test("a double click opens one session, and so does a second click later", async (t) => {
  freezeClock(t);
  const { stripe, buy } = shop();
  const [a, b] = await Promise.all([buy(PLUS), buy(PLUS)]);
  assert.equal(a.status, 200);
  assert.equal(a.url, b.url);
  assert.equal((await buy(PLUS)).url, a.url, "the open page is handed back");
  assert.equal(stripe.sessions.length, 1);
});

test("a double click by a new member makes one customer", async (t) => {
  freezeClock(t);
  const { stripe, ddb, buy } = shop({ row: null });
  const [a, b] = await Promise.all([buy(PLUS), buy(PLUS)]);
  assert.equal(a.url, b.url);
  assert.equal(stripe.customers.length, 1);
  assert.deepEqual(stripe.customers[0].metadata, { product: "quantum-learner", userId: "user-1" });
  assert.equal(ddb.wallet("user-1").stripeCustomerId.S, "cus_new1");
});

test("choosing another plan, language or back again leaves exactly one page open, and never a closed one", async () => {
  const { stripe, buy } = shop();
  const seen = new Set();
  for (const body of [PLUS, PRO, PLUS, { ...PLUS, locale: "es" }]) {
    const { url } = await buy(body);
    assert.equal(seen.has(url), false, "a closed session's url must not come back");
    seen.add(url);
    assert.equal(open(stripe).length, 1);
    assert.equal(open(stripe)[0].url, url);
  }
});

test("a double click that straddles two keys still ends with one page and one customer on the wallet", async (t) => {
  let now = 1_790_000_000_000;
  t.mock.method(Date, "now", () => (now += 60_000));
  const { stripe, ddb, buy } = shop({ row: null });
  const answers = await Promise.all([buy(PLUS), buy(PLUS)]);
  assert.equal(open(stripe).length, 1);
  assert.ok(answers.some((a) => a.url === open(stripe)[0].url));
  assert.equal(open(stripe)[0].customer, ddb.wallet("user-1").stripeCustomerId.S);
});

test("sessions that are not ours to close are left open", async () => {
  const { stripe, buy } = shop();
  stripe.sessions.push(
    { id: "cs_shop", customer: "cus_1", mode: "subscription", status: "open", metadata: { product: "shop" } },
    { id: "cs_topup", customer: "cus_1", mode: "payment", status: "open", metadata: { product: "quantum-learner" } }
  );
  await buy(PLUS);
  assert.equal(open(stripe).length, 3);
});

test("a session about to expire is replaced rather than handed back", async () => {
  const { stripe, buy } = shop();
  const first = await buy(PLUS);
  stripe.sessions[0].expires_at = Date.now() / 1000 + 60;
  assert.notEqual((await buy(PLUS)).url, first.url);
  assert.equal(open(stripe).length, 1);
});

test("paying the open session while choosing another plan ends in 409, never a second session", async () => {
  const subscriptions = [];
  const stripe = stripeWith({ subscriptions });
  const { buy } = shop({ stripe });
  await buy(PLUS);
  const expire = stripe.checkout.sessions.expire;
  stripe.checkout.sessions.expire = async (id) => {
    stripe.sessions[0].status = "complete"; // paid a moment before we tried to close it
    subscriptions.push(subscription());
    return expire(id);
  };
  assert.deepEqual(await buy(PRO), { status: 409, error: "already_subscribed" });
  assert.equal(stripe.sessions.length, 1);
});

/** The first card is declined: the page stays payable and holds an incomplete subscription. */
function declineCard(stripe, subscriptions) {
  const session = stripe.sessions.at(-1);
  subscriptions.push(subscription({ id: `sub_${session.id}`, status: "incomplete", latest_session: session.id }));
}

test("after a declined card the same plan gives back the page that can still be paid", async () => {
  const subscriptions = [];
  const stripe = stripeWith({ subscriptions });
  const { buy } = shop({ stripe });
  const first = await buy(PLUS);
  declineCard(stripe, subscriptions);
  assert.deepEqual(await buy(PLUS), first);
  assert.equal(stripe.sessions.length, 1);
  assert.equal(subscriptions[0].status, "incomplete");
});

test("after a declined card the other plan closes that page and opens a new one", async () => {
  const subscriptions = [];
  const stripe = stripeWith({ subscriptions });
  const { buy } = shop({ stripe });
  const first = await buy(PLUS);
  declineCard(stripe, subscriptions);
  const second = await buy(PRO);
  assert.equal(second.status, 200);
  assert.notEqual(second.url, first.url);
  assert.deepEqual(open(stripe).map((s) => s.url), [second.url]);
  assert.equal(subscriptions[0].status, "incomplete_expired");
});

test("the new page still opens when Stripe is slow to cancel what the closed one held", async () => {
  const subscriptions = [];
  const stripe = stripeWith({ subscriptions });
  const { buy } = shop({ stripe });
  await buy(PLUS);
  declineCard(stripe, subscriptions);
  subscriptions[0].latest_session = "not linked"; // so expiring the page leaves it incomplete
  const create = stripe.checkout.sessions.create;
  let failures = 1;
  stripe.checkout.sessions.create = async (...args) => {
    if (failures-- > 0) throw Object.assign(new Error("in use"), { code: "idempotency_key_in_use" });
    return create(...args);
  };
  assert.equal((await buy(PRO)).status, 200, "the second look must not mistake it for a plan");
});

test("a page still open beside a running plan is closed when the member is turned away", async () => {
  const subscriptions = [];
  const stripe = stripeWith({ subscriptions });
  const { buy } = shop({ stripe });
  await buy(PLUS);
  subscriptions.push(subscription());
  assert.deepEqual(await buy(PRO), { status: 409, error: "already_subscribed" });
  assert.equal(open(stripe).length, 0, "paying it would start a second plan");
});

test("both plans clicked at the same instant leave one page open, and it is one of the two handed back", async () => {
  for (const bodies of [[PLUS, PRO], [PRO, PLUS], [PLUS, PRO, PLUS], [PLUS, { ...PLUS, locale: "es" }]]) {
    const { stripe, buy } = shop();
    const answers = await Promise.all(bodies.map(buy));
    assert.deepEqual(answers.map((a) => a.status), bodies.map(() => 200));
    assert.equal(open(stripe).length, 1);
    assert.ok(answers.some((a) => a.url === open(stripe)[0].url));
  }
});

test("a page paid while the race for it was being settled ends in 409, with nothing left open", async () => {
  const subscriptions = [];
  const stripe = stripeWith({ subscriptions });
  const { buy } = shop({ stripe });
  const list = stripe.checkout.sessions.list;
  let looks = 0;
  stripe.checkout.sessions.list = async (params) => {
    looks += 1;
    if (looks === 2) {
      // Another tab's older page turns up open, and is paid before it can be closed.
      stripe.sessions.unshift({ id: "cs_0", customer: "cus_1", mode: "subscription", status: "open", created: 1, metadata: { product: "quantum-learner" } });
      const seen = await list(params);
      stripe.sessions[0].status = "complete";
      subscriptions.push(subscription());
      return seen;
    }
    return list(params);
  };
  assert.deepEqual(await buy(PRO), { status: 409, error: "already_subscribed" });
  assert.equal(open(stripe).length, 0);
});

test("a key Stripe is still working on is waited out; any other error is passed on", async () => {
  const { stripe, buy } = shop();
  const create = stripe.checkout.sessions.create;
  let failures = 1;
  stripe.checkout.sessions.create = async (...args) => {
    if (failures-- > 0) throw Object.assign(new Error("in use"), { code: "idempotency_key_in_use" });
    return create(...args);
  };
  assert.equal((await buy(PLUS)).status, 200);

  const broken = shop();
  let calls = 0;
  broken.stripe.checkout.sessions.create = async () => {
    calls += 1;
    throw new Error("No such price");
  };
  await assert.rejects(() => broken.buy(PLUS), /No such price/);
  assert.equal(calls, 1);
});

// ---- what every session carries --------------------------------------------------

test("every session is tagged, and so is whatever it creates", async () => {
  const row = { stripeCustomerId: { S: "cus_1" }, tier: { S: "plus" } };
  const { stripe, buy } = shop({ row });
  for (const body of [PLUS, { lookupKey: "ql_credits_2000" }, { amountUsd: 20 }]) await buy(body);
  const [sub, pack, custom] = stripe.sessions;
  for (const s of stripe.sessions) {
    assert.equal(s.metadata.product, "quantum-learner");
    assert.equal(s.metadata.userId, "user-1");
    assert.equal(s.billing_address_collection, "required");
    assert.equal("payment_method_types" in s, false);
  }
  assert.equal(sub.subscription_data.metadata.product, "quantum-learner");
  assert.equal("payment_intent_data" in sub, false, "Stripe refuses it in subscription mode");
  for (const s of [pack, custom]) assert.equal(s.payment_intent_data.metadata.product, "quantum-learner");
});

test("the language sets the page Stripe shows and where cancelling returns; success is one address", async () => {
  const row = { stripeCustomerId: { S: "cus_1" }, tier: { S: "plus" } };
  for (const [locale, stripeLocale, cancel] of [
    ["es", "es", "/es/pricing?checkout=cancelled"],
    ["en", "en", "/pricing?checkout=cancelled"],
    [undefined, undefined, "/pricing?checkout=cancelled"],
    ["fr", undefined, "/pricing?checkout=cancelled"],
    ["constructor", undefined, "/pricing?checkout=cancelled"],
    [{ es: 1 }, undefined, "/pricing?checkout=cancelled"],
  ]) {
    for (const body of [PLUS, { amountUsd: 20 }]) {
      const { stripe, buy } = shop({ row });
      assert.equal((await buy({ ...body, locale })).status, 200);
      const s = stripe.sessions[0];
      assert.equal(s.locale, stripeLocale);
      assert.equal(s.cancel_url, ORIGIN + cancel);
      assert.equal(s.success_url, `${ORIGIN}/workspace?checkout=success`);
    }
  }
});

test("tax, terms and the portal configuration are absent by default and present when asked for", async () => {
  const row = { stripeCustomerId: { S: "cus_1" }, tier: { S: "plus" } };
  const plain = shop({ row });
  await plain.buy(PLUS);
  await plain.portal();
  for (const field of ["automatic_tax", "customer_update", "consent_collection"]) {
    assert.equal(field in plain.stripe.sessions[0], false, field);
  }
  assert.deepEqual(plain.stripe.portal, [{ customer: "cus_1", return_url: `${ORIGIN}/workspace` }]);

  const full = shop({ row, automaticTax: true, termsConsent: true, portalConfiguration: "bpc_1" });
  for (const body of [PLUS, { lookupKey: "ql_credits_2000" }, { amountUsd: 20 }]) await full.buy(body);
  await full.portal();
  assert.equal(full.stripe.sessions.length, 3);
  for (const s of full.stripe.sessions) {
    assert.deepEqual(s.automatic_tax, { enabled: true });
    assert.deepEqual(s.customer_update, { address: "auto" });
    assert.deepEqual(s.consent_collection, { terms_of_service: "required" });
  }
  assert.equal(full.stripe.portal[0].configuration, "bpc_1");
});

test("a lookup key is one of ours or it is refused", async () => {
  for (const lookupKey of ["constructor", "toString", "", null, 7]) {
    assert.deepEqual(await shop().buy({ lookupKey }), { status: 400, error: "unknown lookupKey" });
  }
});
