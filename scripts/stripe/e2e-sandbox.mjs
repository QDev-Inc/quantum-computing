#!/usr/bin/env node
/**
 * Exercise the wallet paths for real: real Stripe objects, real webhook
 * deliveries to a real deployed Lambda, real DynamoDB rows asserted after each
 * step. This is the verification that never existed for this integration.
 *
 * Every claim of the form "tests pass but this cannot be checked end to end" is
 * answered here. The offline suite proves the arithmetic; this proves the wiring
 * — that Stripe emits what we think, subscribes us to it, shapes it the way the
 * handler parses, and that the handler's writes land where the gates read.
 *
 * SANDBOX ONLY. Refuses any live key before doing anything else, and refuses to
 * run until the sandbox account id is recorded in lib/accounts.mjs. The key comes
 * from the STRIPE_API_KEY environment variable and must be a full test key: this
 * harness creates customers, refunds and disputes.
 *
 *   QL_AWS_PROFILE=<profile> node scripts/stripe/e2e-sandbox.mjs \
 *     --expect-account sandbox \
 *     --aws-account "<AWS account name>" \
 *     --table quantum-stripe-sandbox-wallet \
 *     --sub e2e-$(date +%s)            # the member id these rows are keyed by
 *
 * The `second` step runs the real handler in this process, so it needs
 * `npm ci` in lambda/stripe first.
 *
 *   --only grant,refund      run a subset (default: all)
 *   --keep                   leave objects behind for inspection
 *   --webhook-endpoint we_   which endpoint `replay` resends to (default: the
 *                            account's only enabled one)
 *
 * WHAT EACH STEP PROVES, and why it is shaped the way it is:
 *
 *   grant     A subscription created WITH metadata.{userId,tier,credits} emits
 *             invoice.paid (billing_reason: subscription_create). Proves the
 *             Basil `parent.subscription_details` read, the subscriptions
 *             re-retrieve, the PaymentIntent resolution through
 *             invoices.retrieve(expand:['payments']), and that a RECEIPT# row is
 *             written with amountPaidCents.
 *
 *   renewal   A test clock advanced past the period boundary emits a SECOND
 *             invoice.paid (subscription_cycle). With a debt seeded first, this
 *             is the only real proof of the #218 garnish: the grant pays the
 *             debt down before anything becomes spendable.
 *             NOTE: two advances are required. The renewal invoice is created in
 *             `draft` and sits ~1h of simulated time before it is paid.
 *
 *   refund    A PARTIAL refund (a quarter of the charge) then the remainder.
 *             reclaim()'s target is absolute (amount_refunded is cumulative), so
 *             the second refund must move refundedCredits from the first
 *             clawback to the whole grant with a DELTA of the remainder, not the
 *             whole grant again. That two-step is the whole point; a single full
 *             refund would pass even with incremental arithmetic. Every figure is
 *             derived from CATALOG and from what Stripe actually charged.
 *
 *   dispute   A real chargeback via pm_card_createDispute, then WON via
 *             evidence[uncategorized_text]=winning_evidence. Proves #217 end to
 *             end: funds_withdrawn books the shortfall as clawbackOwedCredits,
 *             funds_reinstated returns exactly what was taken and clears exactly
 *             the debt it created. Seeded so the balance cannot cover the
 *             clawback, because unrecovered > 0 is the only interesting case.
 *
 *   prorate   #230's pro-rate branch. Stripe cannot produce a partial dispute in
 *             test mode at all (no create endpoint, no amount param, no test
 *             helper), so the DENOMINATOR is seeded instead: amountPaidCents
 *             lives in our table, not Stripe's. The dispute event is 100% real;
 *             only the receipt's notion of what was paid is adjusted.
 *
 *   replay    stripe events resend against the deployed endpoint. The only way to
 *             get a genuine duplicate delivery on demand, and therefore the only
 *             real test of applyOnce's EVENT# idempotency leg.
 *             Its assertion is a NEGATIVE (the wallet must not move), so it needs
 *             positive controls or it passes vacuously: it resends the event THIS
 *             run's grant produced, requires the handler's EVENT# row for it to
 *             already exist, pins the endpoint, and waits for Stripe to report the
 *             redelivery drained before reading the wallet. A redelivery that is
 *             never observed is a FAILED step, not a pass.
 *
 * `renewal` and the next five each use a member of their own (`<sub>-<step>`), so
 * no step can pass on another one's credits.
 *
 *   decline   A renewal whose card is declined. The month was not paid for, so no
 *             credits may arrive, and the wallet must say past_due so the site can
 *             ask for a new card.
 *
 *   cancel    Cancel at the end of the period, which is what the portal does. The
 *             plan stays until the period ends, then the tier drops to free. The
 *             credits already paid for stay.
 *
 *   cancelnow Immediate cancellation, which is what support does. Same ending
 *             without the wait.
 *
 *   change    A move from Plus to Pro inside a paid month. Plan changes are off in
 *             the portal, but the Dashboard can still make one. It emits invoice.paid
 *             with billing_reason subscription_update, which must grant NOTHING:
 *             that invoice is a difference, not a month. A negative again, so the
 *             controls are that the invoice was paid, that Stripe has no delivery
 *             of its event left to make, and that the tier did become pro.
 *
 *   second    POST /checkout for a member who already has a plan answers 409
 *             already_subscribed. The real handler runs here against the real
 *             sandbox, with only DynamoDB stubbed, and it is also asked for a
 *             member with no plan, which must get a Checkout page.
 *
 * NOT COVERED, and to be done by hand in a browser before live: signing in,
 * paying on Stripe's own Checkout page, and the portal's screens.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { CATALOG, PRODUCT_METADATA, STRIPE_API_VERSION } from "../../lambda/stripe/catalog.mjs";
import { resolveAccount, writeTarget } from "./lib/accounts.mjs";
import { assertAccount, die, parseArgs, stripeClient } from "./lib/preamble.mjs";
import { pinAwsAccount } from "../lib/aws-target.mjs";

const { flag, has } = parseArgs(process.argv.slice(2));
const key = process.env.STRIPE_API_KEY;
const table = flag("--table");
const sub = flag("--sub");
const region = flag("--region", "us-east-2");
const only = (flag("--only") ?? "").split(",").filter(Boolean);
const keep = has("--keep");
// Which endpoint the replay step resends to. Discovered when the account has
// exactly one enabled endpoint; required when it has more.
const webhookEndpoint = flag("--webhook-endpoint");

const fail = (m) => {
  console.error(m);
  process.exit(2);
};
if (!key) fail("STRIPE_API_KEY is not set. Pass it by environment, never as an argument.");
if (/^(sk|rk)_live_/.test(key)) fail("REFUSING: that is a LIVE key. This harness creates disputes and refunds.");
let expectAccount;
try {
  expectAccount = resolveAccount(flag("--expect-account"));
  if (!expectAccount) fail("--expect-account sandbox is required.");
  writeTarget({ key, expectAccount, apply: true });
} catch (err) {
  fail(err.message);
}
if (!table) fail("--table <ddb-table> is required (the SANDBOX stack's wallet table).");
// The Stripe half of this harness's isolation was enforced and the DynamoDB half
// was only a comment. `quantum-stripe-wallet` and `quantum-stripe-sandbox-wallet`
// live in ONE AWS account and differ by one word, and the seeds below are
// absolute SET writes — they destroy a balance rather than adjust it. A refusal
// here matches the energy of the sk_live_ refusal above.
if (!/sandbox/.test(table)) {
  fail(`REFUSING: --table ${table} does not look like a sandbox table. This harness issues absolute SET writes to wallet rows.`);
}
if (!sub) fail("--sub <cognito-sub> is required — the identity these wallet rows are keyed by.");

// WHICH AWS ACCOUNT, before Stripe or AWS is touched.
pinAwsAccount({ accountName: flag("--aws-account") });

const client = stripeClient(key);
const api = (method, path, params) => client.request(method, path, params);

/** Read the wallet row. Values, not shapes — this is the assertion surface. */
function wallet(who = sub) {
  const r = spawnSync(
    "aws",
    ["dynamodb", "get-item", "--table-name", table, "--region", region,
     "--key", JSON.stringify({ pk: { S: `WALLET#${who}` } }), "--output", "json"],
    { encoding: "utf8" }
  );
  if (r.status !== 0) throw new Error(`ddb get-item failed: ${r.stderr}`);
  const item = JSON.parse(r.stdout || "{}").Item;
  return {
    credits: Number(item?.credits?.N ?? 0),
    owed: Number(item?.clawbackOwedCredits?.N ?? 0),
    tier: item?.tier?.S ?? null,
    status: item?.subscriptionStatus?.S ?? null,
    exists: Boolean(item),
  };
}

/**
 * The handler's idempotency marker for one Stripe event. Its presence is the
 * positive control the replay step needs: it proves the deployed handler has
 * actually processed THIS event id, so a redelivery of it must hit applyOnce's
 * EVENT# leg rather than being an event the endpoint under test never saw.
 */
function eventRow(id) {
  const r = spawnSync(
    "aws",
    ["dynamodb", "get-item", "--table-name", table, "--region", region,
     "--key", JSON.stringify({ pk: { S: `EVENT#${id}` } }), "--output", "json"],
    { encoding: "utf8" }
  );
  if (r.status !== 0) throw new Error(`ddb get-item failed: ${r.stderr}`);
  return Boolean(JSON.parse(r.stdout || "{}").Item);
}

function receipt(pi) {
  const r = spawnSync(
    "aws",
    ["dynamodb", "get-item", "--table-name", table, "--region", region,
     "--key", JSON.stringify({ pk: { S: `RECEIPT#${pi}` } }), "--output", "json"],
    { encoding: "utf8" }
  );
  const item = JSON.parse(r.stdout || "{}").Item;
  return item
    ? {
        purchased: Number(item.purchasedCredits?.N ?? 0),
        refunded: Number(item.refundedCredits?.N ?? 0),
        disputed: Number(item.disputedCredits?.N ?? 0),
        amountPaidCents: item.amountPaidCents ? Number(item.amountPaidCents.N) : null,
        exists: true,
      }
    : { exists: false };
}

function seedWallet(fields, who = sub) {
  const expr = [];
  const vals = {};
  for (const [k, v] of Object.entries(fields)) {
    expr.push(`${k} = :${k}`);
    vals[`:${k}`] = typeof v === "number" ? { N: String(v) } : { S: v };
  }
  const r = spawnSync(
    "aws",
    ["dynamodb", "update-item", "--table-name", table, "--region", region,
     "--key", JSON.stringify({ pk: { S: `WALLET#${who}` } }),
     "--update-expression", `SET ${expr.join(", ")}`,
     "--expression-attribute-values", JSON.stringify(vals)],
    { encoding: "utf8" }
  );
  if (r.status !== 0) throw new Error(`ddb seed failed: ${r.stderr}`);
}

/**
 * Stand up a RECEIPT# row in ONE write, `sub` included.
 *
 * It has to be one write, and it has to happen before the charge is confirmed.
 * A test dispute fires the instant the charge succeeds, and the webhook beat a
 * two-call seed here: reclaim() found a row carrying numbers but no `sub`, took
 * the `!sub` branch, and logged "purchase receipt is malformed; credits NOT
 * reclaimed". The handler was right; the harness was racing it.
 */
function seedReceipt(pi, fields) {
  const expr = [];
  const names = { "#sub": "sub" };
  const vals = {};
  for (const [k, v] of Object.entries(fields)) {
    const slot = k === "sub" ? "#sub" : k;
    expr.push(`${slot} = :${k}`);
    vals[`:${k}`] = typeof v === "number" ? { N: String(v) } : { S: v };
  }
  const r = spawnSync(
    "aws",
    ["dynamodb", "update-item", "--table-name", table, "--region", region,
     "--key", JSON.stringify({ pk: { S: `RECEIPT#${pi}` } }),
     "--update-expression", `SET ${expr.join(", ")}`,
     "--expression-attribute-names", JSON.stringify(names),
     "--expression-attribute-values", JSON.stringify(vals)],
    { encoding: "utf8" }
  );
  if (r.status !== 0) throw new Error(`ddb seed receipt failed: ${r.stderr}`);
}

/**
 * A real chargeback whose receipt is already in place when it lands.
 * `pm_card_createDispute` disputes the moment the charge succeeds, so the PI is
 * created UNCONFIRMED, the receipt is written, and only then is it confirmed.
 */
async function disputedCharge({ amountCents, purchasedCredits, amountPaidCents }) {
  const pi = await api("POST", "payment_intents", {
    amount: String(amountCents),
    currency: "usd",
    payment_method: "pm_card_createDispute",
    confirm: "false",
    "automatic_payment_methods[enabled]": "true",
    "automatic_payment_methods[allow_redirects]": "never",
  });
  seedReceipt(pi.id, {
    sub,
    purchasedCredits,
    refundedCredits: 0,
    disputedCredits: 0,
    amountPaidCents,
  });
  await api("POST", `payment_intents/${pi.id}/confirm`, {});
  return pi.id;
}

/**
 * The endpoint a resend must be pinned to. `stripe events resend` with no
 * --webhook-endpoint fans out to every subscribed endpoint, and a rotation
 * deliberately leaves two coexisting, so an unpinned resend can prove something
 * about an endpoint that is not the one under test.
 */
async function soleEnabledEndpoint() {
  const enabled = (await client.listAll("webhook_endpoints")).filter((e) => e.status === "enabled");
  assert(enabled.length > 0, "no enabled webhook endpoint in this account");
  assert(
    enabled.length === 1,
    `${enabled.length} enabled endpoints; pass --webhook-endpoint we_... to name the one under test`
  );
  return enabled[0].id;
}

/**
 * Watch a redelivery actually go out. `pending_webhooks` is Stripe's own count
 * of deliveries still queued for an event: a resend pushes it above zero and it
 * falls back to zero once the attempt has been made. That rise-and-fall is the
 * only signal available here, because the handler is expected to write NOTHING
 * — "the wallet did not move" is equally what a resend that never left the
 * building looks like.
 *
 * Polled fast, because a sandbox delivery can complete in well under a second.
 * If this ever races, widen the budget; do not go back to sleeping blind and
 * calling the result a pass.
 */
async function untilRedelivered(eventId, timeoutMs = 60_000) {
  const started = Date.now();
  let queued = false;
  while (Date.now() - started < timeoutMs) {
    const e = await api("GET", `events/${eventId}`);
    if (Number(e.pending_webhooks ?? 0) > 0) queued = true;
    else if (queued) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

/** Webhook delivery is asynchronous. Poll the row rather than sleeping blind. */
async function until(desc, predicate, timeoutMs = 90_000, who = sub) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeoutMs) {
    last = wallet(who);
    if (predicate(last)) return last;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`timed out waiting for ${desc}. last wallet: ${JSON.stringify(last)}`);
}

const results = [];
const step = async (name, fn) => {
  if (only.length && !only.includes(name)) return;
  process.stdout.write(`  ${name.padEnd(9)} `);
  try {
    const note = await fn();
    console.log(`PASS  ${note ?? ""}`);
    results.push({ name, ok: true });
  } catch (err) {
    console.log(`FAIL  ${err.message}`);
    results.push({ name, ok: false, err: err.message });
  }
};

const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

// ---- preflight -----------------------------------------------------------------
const account = await assertAccount(client, expectAccount).catch((err) => fail(err.message));
console.log(`\n  e2e against ${account.id} (${account.settings?.dashboard?.display_name ?? "?"})`);
console.log(`  wallet rows keyed by ${sub} in ${table}\n`);

// The grant under test, from the SAME table the deployed handler reads. Typed in
// by hand, this harness was self-consistent with itself rather than with CATALOG:
// change CATALOG.ql_plus_monthly.credits and every parity script would pass, this
// driver would still pass, and it would be proving the pipeline with a number no
// real /checkout would ever send.
const PLUS_CREDITS = CATALOG.ql_plus_monthly.credits;
// The debt the renewal step seeds so the grant has something to garnish.
const SEEDED_DEBT = 800;

const created = { clocks: [], customers: [], subs: [] };
let subscriptionPi = null;
let topupPi = null;
// What the subscription actually charged, in CENTS. Credits and cents are
// different units that happen to coincide for Plus at the $0.01 peg, which is
// exactly why the two must not share a literal.
let subscriptionCents = null;
// The invoice.paid event THIS run produced. The replay step resends exactly
// this one: an event picked by `events?limit=1` belongs to whatever ran last,
// and a redelivery of a stranger's event cannot move this wallet no matter how
// broken the idempotency leg is — a guaranteed pass.
let grantEventId = null;

async function priceOf(lookupKey) {
  const price = (await api("GET", `prices?lookup_keys[]=${lookupKey}&limit=1&active=true`)).data[0];
  assert(price, `no active ${lookupKey} price — run provision-catalog.mjs first`);
  return price;
}

/** Move simulated time, and wait for Stripe to finish acting on it. */
async function advanceClock(clockId, to) {
  await api("POST", `test_helpers/test_clocks/${clockId}/advance`, { frozen_time: String(to) });
  for (let i = 0; i < 60; i++) {
    const c = await api("GET", `test_helpers/test_clocks/${clockId}`);
    if (c.status === "ready") return;
    if (c.status === "internal_failure") throw new Error("test clock advance failed");
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("test clock did not become ready");
}

/**
 * A member of this step's own, on Plus, whose first month has been granted. The
 * subscription carries the metadata /checkout stamps. With `clock`, time can be
 * moved for them.
 */
async function plusMember(name, { clock = false } = {}) {
  const who = `${sub}-${name}`;
  const start = Math.floor(Date.now() / 1000);
  let clockId;
  if (clock) {
    clockId = (await api("POST", "test_helpers/test_clocks", { frozen_time: String(start), name: `e2e ${who}` })).id;
    created.clocks.push(clockId);
  }
  const customer = await api("POST", "customers", {
    email: `${who}@e2e.invalid`,
    ...(clockId ? { test_clock: clockId } : {}),
    payment_method: "pm_card_visa",
    "invoice_settings[default_payment_method]": "pm_card_visa",
    "metadata[userId]": who,
    "metadata[product]": PRODUCT_METADATA.product,
  });
  if (!clockId) created.customers.push(customer.id);
  const subscription = await api("POST", "subscriptions", {
    customer: customer.id,
    "items[0][price]": (await priceOf("ql_plus_monthly")).id,
    "metadata[userId]": who,
    "metadata[product]": PRODUCT_METADATA.product,
    "metadata[tier]": "plus",
    "metadata[credits]": String(PLUS_CREDITS),
  });
  if (!clockId) created.subs.push(subscription.id);
  await until("the first month's credits", (x) => x.credits === PLUS_CREDITS && x.tier === "plus", 120_000, who);
  return { who, start, clockId, customer, subscription };
}

// ---- grant ---------------------------------------------------------------------
await step("grant", async () => {
  const price = (await api("GET", "prices?lookup_keys[]=ql_plus_monthly&limit=1&active=true")).data[0];
  assert(price, "no active ql_plus_monthly price — run provision-catalog.mjs first");

  const customer = await api("POST", "customers", {
    email: `${sub}@e2e.invalid`,
    payment_method: "pm_card_visa",
    "invoice_settings[default_payment_method]": "pm_card_visa",
    "metadata[userId]": sub,
    "metadata[product]": PRODUCT_METADATA.product,
  });
  created.customers.push(customer.id);

  // The same metadata /checkout stamps: whose subscription this is, and that it
  // is Learn's and not another product's on the same Stripe account.
  const subscription = await api("POST", "subscriptions", {
    customer: customer.id,
    "items[0][price]": price.id,
    "metadata[userId]": sub,
    "metadata[product]": PRODUCT_METADATA.product,
    "metadata[tier]": "plus",
    "metadata[credits]": String(PLUS_CREDITS),
  });
  created.subs.push(subscription.id);
  subscriptionCents = price.unit_amount;

  const w = await until("invoice.paid to credit the wallet", (x) => x.credits >= PLUS_CREDITS);
  assert(w.tier === "plus", `tier is ${w.tier}, expected plus`);
  assert(w.status === "active", `subscriptionStatus is ${w.status}, expected active`);

  const inv = (await api("GET", `invoices?subscription=${subscription.id}&limit=1`)).data[0];
  const full = await api("GET", `invoices/${inv.id}?expand[]=payments`);
  subscriptionPi = full.payments?.data?.find((p) => p.payment?.payment_intent)?.payment?.payment_intent;
  assert(subscriptionPi, "no PaymentIntent resolved on the invoice — the receipt cannot be written");
  // The event that carried this invoice, kept for the replay step. Stripe has no
  // "events for object" filter, so the type-filtered page is scanned for it.
  const events = (await api("GET", "events?type=invoice.paid&limit=100")).data ?? [];
  grantEventId = events.find((e) => e.data?.object?.id === inv.id)?.id ?? null;
  assert(grantEventId, `no invoice.paid event found for invoice ${inv.id}`);

  const r = receipt(subscriptionPi);
  assert(r.exists, `no RECEIPT# row for ${subscriptionPi}`);
  assert(r.purchased === PLUS_CREDITS, `receipt purchased=${r.purchased}, expected ${PLUS_CREDITS}`);
  assert(
    r.amountPaidCents === subscriptionCents,
    `receipt amountPaidCents=${r.amountPaidCents}, expected ${subscriptionCents}`
  );
  return `credits=${w.credits} tier=${w.tier} receipt=${subscriptionPi}`;
});

// ---- renewal (#218 garnish) ------------------------------------------------------
await step("renewal", async () => {
  const m = await plusMember("renewal", { clock: true });
  const before = wallet(m.who);

  // Seed a debt so the renewal has something to garnish. This is the #218 case:
  // before the fix, the grant landed in full and the debt never moved.
  seedWallet({ clawbackOwedCredits: SEEDED_DEBT }, m.who);

  // Two advances: past the period boundary, then past the ~1h the renewal
  // invoice spends in `draft` before it is paid.
  await advanceClock(m.clockId, m.start + 32 * 24 * 3600);
  await advanceClock(m.clockId, m.start + 32 * 24 * 3600 + 7200);

  const w = await until(
    "the renewal grant to garnish the debt",
    (x) => x.owed === 0 && x.credits > before.credits,
    180_000,
    m.who
  );
  const gained = w.credits - before.credits;
  const expected = PLUS_CREDITS - SEEDED_DEBT;
  assert(
    gained === expected,
    `renewal added ${gained} spendable credits, expected ${expected} (${PLUS_CREDITS} grant − ${SEEDED_DEBT} debt)`
  );
  return `credits +${gained}, debt ${SEEDED_DEBT} -> 0`;
});

// ---- refund (partial then remainder) ---------------------------------------------
await step("refund", async () => {
  assert(subscriptionPi, "no PaymentIntent from the grant step — run with grant enabled");
  assert(subscriptionCents, "no charge amount from the grant step — run with grant enabled");
  const before = wallet();

  // A quarter of the charge, then the rest. Both are CENTS against the charge and
  // are derived from what Stripe actually billed; the expected clawbacks are the
  // handler's own arithmetic over the grant CATALOG stamped. The two units are
  // only numerically equal because Plus happens to sit on the $0.01 peg.
  const partialCents = Math.round(subscriptionCents / 4);
  const remainderCents = subscriptionCents - partialCents;
  const expectedFirst = Math.floor((PLUS_CREDITS * partialCents) / subscriptionCents);
  const expectedSecond = PLUS_CREDITS - expectedFirst;

  await api("POST", "refunds", { payment_intent: subscriptionPi, amount: String(partialCents) });
  const partial = await until("the partial refund clawback", (x) => x.credits <= before.credits - expectedFirst);
  const firstDelta = before.credits - partial.credits;
  assert(firstDelta === expectedFirst, `partial refund reclaimed ${firstDelta}, expected ${expectedFirst}`);

  await api("POST", "refunds", { payment_intent: subscriptionPi, amount: String(remainderCents) });
  const full = await until(
    "the remaining refund clawback",
    (x) => x.credits <= partial.credits - Math.ceil(expectedSecond / 2)
  );
  const secondDelta = partial.credits - full.credits;
  // The target is ABSOLUTE: amount_refunded is cumulative (the whole charge now),
  // so the counter moves expectedFirst -> the full grant and the DELTA is the
  // remainder. An incremental implementation would reclaim the whole grant here
  // and overdraw by expectedFirst.
  assert(
    secondDelta === expectedSecond,
    `second refund reclaimed ${secondDelta}, expected ${expectedSecond} (delta, not a re-clawback)`
  );
  const r = receipt(subscriptionPi);
  assert(r.refunded === PLUS_CREDITS, `receipt refundedCredits=${r.refunded}, expected ${PLUS_CREDITS}`);
  return `deltas ${expectedFirst} then ${expectedSecond} (absolute target), refundedCredits=${PLUS_CREDITS}`;
});

// ---- dispute withdrawn then WON (#217) -------------------------------------------
await step("dispute", async () => {
  // Balance BELOW the clawback so unrecovered > 0 — the only case where #217's
  // restore arithmetic does anything. Seeded before the charge, like the receipt.
  seedWallet({ credits: 500, clawbackOwedCredits: 0 });
  topupPi = await disputedCharge({ amountCents: 2000, purchasedCredits: 2000, amountPaidCents: 2000 });

  const withdrawn = await until("funds_withdrawn to book the shortfall", (x) => x.owed > 0, 120_000);
  assert(withdrawn.credits === 0, `credits=${withdrawn.credits}, expected 0 (floored)`);
  assert(withdrawn.owed === 1500, `owed=${withdrawn.owed}, expected 1500 (2000 clawback − 500 balance)`);

  const dispute = (await api("GET", `disputes?payment_intent=${topupPi}&limit=1`)).data[0];
  assert(dispute, "no dispute found on the charge");
  const form = new URLSearchParams({ submit: "true" });
  form.set("evidence[uncategorized_text]", "winning_evidence");
  await api("POST", `disputes/${dispute.id}`, form);

  const won = await until("funds_reinstated to unwind both halves", (x) => x.owed === 0, 120_000);
  assert(won.credits === 500, `credits=${won.credits}, expected 500 — exactly what was taken, not the whole grant`);
  return `withdrawn: 500->0 owed=1500;  won: credits->500 owed->0`;
});

// ---- #230 pro-rate ---------------------------------------------------------------
await step("prorate", async () => {
  // Stripe cannot emit a partial dispute in test mode at all — no create
  // endpoint, no amount param, no test helper. The denominator lives in OUR
  // table though, so a full-amount dispute against a receipt that records a
  // LARGER amountPaidCents exercises the real pro-rate branch with a 100% real
  // Stripe dispute event.
  //
  // This cannot reuse the dispute above by resending its event: applyOnce's
  // EVENT# leg correctly refuses a duplicate id, so a resend is a no-op by
  // design (that is what the `replay` step proves). It needs its own charge.
  seedWallet({ credits: 2000, clawbackOwedCredits: 0 });
  const pi = await disputedCharge({ amountCents: 2000, purchasedCredits: 2000, amountPaidCents: 8000 });

  const w = await until("the pro-rated clawback", (x) => x.credits < 2000, 120_000);
  const taken = 2000 - w.credits;
  assert(taken === 500, `pro-rated clawback took ${taken}, expected 500 (2000c of 8000c = 25% of 2000 credits)`);
  assert(w.owed === 0, `owed=${w.owed}, expected 0 — the balance covered a pro-rated clawback`);
  return `2000c against an 8000c receipt = 25% -> 500 credits, not 2000  (${pi})`;
});

// ---- replay (idempotency) ---------------------------------------------------------
//
// This is the one step whose assertion is a NEGATIVE — the wallet must not move
// — so it needs a positive control or it passes for all the wrong reasons: a
// redelivery that never landed, a CLI that is not installed, an event that
// belongs to another run, a resend routed to a different endpoint. Each of those
// also leaves the wallet unchanged.
await step("replay", async () => {
  assert(grantEventId, "no invoice.paid event from the grant step — run replay with grant enabled");
  // Control 1: the handler has demonstrably processed THIS event id already, so
  // a duplicate of it has to reach applyOnce's EVENT# leg.
  assert(
    eventRow(grantEventId),
    `no EVENT# row for ${grantEventId} — the handler never recorded the original delivery, so a redelivery proves nothing`
  );
  const endpointId = webhookEndpoint ?? (await soleEnabledEndpoint());
  const before = wallet();

  const r = spawnSync(
    "stripe",
    ["events", "resend", grantEventId, "--webhook-endpoint", endpointId],
    // The CLI reads STRIPE_API_KEY from the environment, ahead of any profile.
    // Passing --api-key would put the key in the process table.
    { encoding: "utf8", env: { ...process.env, STRIPE_API_KEY: key } }
  );
  // A missing CLI lands in r.error, not r.stderr — which is why the old failure
  // message read "failed: undefined".
  assert(!r.error, `stripe events resend could not run: ${r.error.message}`);
  assert(r.status === 0, `stripe events resend failed: ${(r.stderr || r.stdout || "").slice(0, 200)}`);

  // Control 2: the redelivery is observed leaving Stripe before the negative is
  // asserted. Timing out here is a FAILED step, not a pass.
  assert(await untilRedelivered(grantEventId), `no redelivery of ${grantEventId} was ever observed leaving Stripe`);
  await new Promise((res) => setTimeout(res, 2000)); // let the handler's writes settle

  const after = wallet();
  assert(
    after.credits === before.credits && after.owed === before.owed,
    `replay moved the wallet: ${JSON.stringify(before)} -> ${JSON.stringify(after)} — EVENT# idempotency leg failed`
  );
  return `${grantEventId} redelivered to ${endpointId}; wallet unchanged`;
});

// ---- a declined renewal ------------------------------------------------------------
await step("decline", async () => {
  const m = await plusMember("decline", { clock: true });
  // Attaches cleanly and is declined on every charge.
  const pm = await api("POST", "payment_methods/pm_card_chargeCustomerFail/attach", { customer: m.customer.id });
  await api("POST", `customers/${m.customer.id}`, { "invoice_settings[default_payment_method]": pm.id });

  await advanceClock(m.clockId, m.start + 32 * 24 * 3600);
  await advanceClock(m.clockId, m.start + 32 * 24 * 3600 + 7200);

  const w = await until("the wallet to show the failed payment", (x) => x.status === "past_due", 180_000, m.who);
  assert(w.credits === PLUS_CREDITS, `credits=${w.credits}, expected ${PLUS_CREDITS} — an unpaid month must grant nothing`);
  return `past_due, credits still ${w.credits}`;
});

// ---- cancel at the end of the period -------------------------------------------------
await step("cancel", async () => {
  const m = await plusMember("cancel", { clock: true });
  await api("POST", `subscriptions/${m.subscription.id}`, { cancel_at_period_end: "true" });
  await advanceClock(m.clockId, m.start + 10 * 24 * 3600);
  const during = wallet(m.who);
  assert(during.tier === "plus", `tier=${during.tier} ten days in, expected plus until the paid period ends`);

  await advanceClock(m.clockId, m.start + 32 * 24 * 3600);
  const after = await until("the plan to end", (x) => x.tier === "free", 180_000, m.who);
  assert(after.credits === PLUS_CREDITS, `credits=${after.credits}, expected ${PLUS_CREDITS} — paid-for credits stay, and no new month was bought`);
  return `plus until the period ended, then free; credits kept`;
});

// ---- immediate cancellation -----------------------------------------------------------
await step("cancelnow", async () => {
  const m = await plusMember("cancelnow");
  await api("DELETE", `subscriptions/${m.subscription.id}`);
  const w = await until("the tier to drop", (x) => x.tier === "free", 90_000, m.who);
  assert(w.credits === PLUS_CREDITS, `credits=${w.credits}, expected ${PLUS_CREDITS}`);
  return `free at once; credits kept`;
});

// ---- a plan change inside a paid month --------------------------------------------------
await step("change", async () => {
  const m = await plusMember("change");
  await api("POST", `subscriptions/${m.subscription.id}`, {
    "items[0][id]": m.subscription.items.data[0].id,
    "items[0][price]": (await priceOf("ql_pro_monthly")).id,
    proration_behavior: "always_invoice",
  });

  // Control 1: the invoice this step is about exists and was really paid.
  const invoices = (await api("GET", `invoices?subscription=${m.subscription.id}&limit=10`)).data;
  const inv = invoices.find((x) => x.billing_reason === "subscription_update");
  assert(inv?.status === "paid" && inv.amount_paid > 0, "no paid subscription_update invoice, so this step proves nothing");
  // Control 2: its event exists and Stripe has finished delivering it.
  const started = Date.now();
  let evt;
  while (Date.now() - started < 90_000) {
    const events = (await api("GET", "events?type=invoice.paid&limit=100")).data ?? [];
    evt = events.find((e) => e.data?.object?.id === inv.id);
    if (evt && Number(evt.pending_webhooks ?? 0) === 0) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  assert(evt, `no invoice.paid event found for ${inv.id}`);
  assert(Number(evt.pending_webhooks ?? 0) === 0, `${evt.id} was never accepted by the endpoint`);
  await new Promise((r) => setTimeout(r, 2000)); // let the handler's writes settle

  // Control 3: the change itself did reach the wallet.
  const w = await until("the tier to follow the plan", (x) => x.tier === "pro", 90_000, m.who);
  assert(w.credits === PLUS_CREDITS, `credits=${w.credits}, expected ${PLUS_CREDITS} — a proration invoice must grant nothing`);
  return `${inv.amount_paid}c proration paid (${evt.id}); credits unchanged, tier ${w.tier}`;
});

// ---- a second subscription ------------------------------------------------------------
await step("second", async () => {
  const handler = new URL("../../lambda/stripe/index.mjs", import.meta.url);
  let Stripe;
  try {
    Stripe = createRequire(handler)("stripe"); // the handler's own copy
  } catch {
    throw new Error("the handler's packages are not installed; run npm ci in lambda/stripe");
  }
  const { createHandlerCore } = await import(handler.href);
  const m = await plusMember("second");

  /** POST /checkout through the real handler, as a member bound to `customerId`. */
  const checkout = async (customerId) => {
    const core = createHandlerCore({
      stripe: new Stripe(key, { apiVersion: STRIPE_API_VERSION }),
      ddb: {
        send: async (cmd) =>
          cmd.constructor.name === "GetItemCommand" ? { Item: { stripeCustomerId: { S: customerId } } } : {},
      },
      tableName: "e2e-stub",
      webhookSecret: "whsec_unused",
      siteOrigin: "https://learn.quantumdev.io",
    });
    const res = await core({
      requestContext: { http: { method: "POST", path: "/checkout" }, authorizer: { jwt: { claims: { sub: m.who } } } },
      headers: {},
      body: JSON.stringify({ lookupKey: "ql_pro_monthly" }),
    });
    return { status: res.statusCode, body: JSON.parse(res.body) };
  };

  const refused = await checkout(m.customer.id);
  assert(
    refused.status === 409 && refused.body.error === "already_subscribed",
    `a second plan answered ${refused.status} ${JSON.stringify(refused.body)}, expected 409 already_subscribed`
  );

  // The control: the same request for somebody with no plan is served.
  const newcomer = await api("POST", "customers", { email: `${m.who}-new@e2e.invalid` });
  created.customers.push(newcomer.id);
  const served = await checkout(newcomer.id);
  assert(served.status === 200 && served.body.url, `a first plan answered ${served.status} ${JSON.stringify(served.body)}, expected a Checkout page`);
  const session = served.body.url.match(/cs_[A-Za-z0-9_]+/)?.[0];
  if (session) await api("POST", `checkout/sessions/${session}/expire`, {});
  return "409 already_subscribed for a subscriber; a Checkout page for a newcomer";
});

// ---- teardown ----------------------------------------------------------------------
if (!keep) {
  for (const id of created.clocks) await api("DELETE", `test_helpers/test_clocks/${id}`).catch(() => {});
  for (const id of created.subs) await api("DELETE", `subscriptions/${id}`).catch(() => {});
  for (const id of created.customers) await api("DELETE", `customers/${id}`).catch(() => {});
}

const failed = results.filter((r) => !r.ok);
console.log(
  `\n  ${results.length - failed.length}/${results.length} steps passed` +
    (keep ? "  (objects kept)" : "  (sandbox objects cleaned up)") + "\n"
);
process.exit(failed.length ? 1 : 0);
