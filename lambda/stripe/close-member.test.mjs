/**
 * close-member.mjs: ending a member's plan when their QDEV account is closed.
 * Offline: the same Stripe and DynamoDB stand-ins the money tests use.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { AWS_CLIENT_OPTIONS, createCloseMember, MEMBER_NOT_CLOSED } from "./close-member.mjs";
import { captureConsoleError } from "./__fixtures__/console.mjs";
import { ledgerDdb, recording } from "./__fixtures__/ledger-ddb.mjs";
import { fakeStripe, missing, openSession, subscription } from "./__fixtures__/stripe.mjs";

const SUB = "user-9";
const row = (over = {}) => ({ pk: { S: `WALLET#${SUB}` }, stripeCustomerId: { S: "cus_1" }, credits: { N: "1500" }, ...over });

function setup({ wallet = row(), ddb, ...stripe } = {}) {
  const client = fakeStripe(stripe);
  const db = ddb ?? recording(ledgerDdb(wallet ? { [`WALLET#${SUB}`]: wallet } : {}));
  const close = createCloseMember({ stripe: client, ddb: db, tableName: "t", pause: async () => {} });
  return { stripe: client, ddb: db, close };
}

/** Run it, expecting a refusal, and hand back what it logged. */
async function refused(fn) {
  let answer;
  const lines = await captureConsoleError(async () => {
    answer = await fn();
  });
  assert.equal(answer.ok, false);
  assert.equal(lines.length, 1, "one line for each refusal");
  assert.equal(lines[0][0], MEMBER_NOT_CLOSED);
  return { answer, line: lines[0].join(" ") };
}

test("ends the plan now, with no refund and no part-month bill, and writes nothing", async () => {
  const { stripe, ddb, close } = setup();
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 1 });
  assert.deepEqual(stripe.calls.subsCancel, [{ id: "sub_1", params: { invoice_now: false, prorate: false } }]);
  assert.equal(stripe.subs.get("sub_1").status, "canceled");
  assert.deepEqual(ddb.calls.map((c) => c.name), ["GetItemCommand"], "the webhook records the cancellation");
  assert.equal(ddb.calls[0].input.ConsistentRead, true);
});

test("running it again answers ok and cancels nothing", async () => {
  const { stripe, close } = setup();
  await close({ sub: SUB });
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 0 });
  assert.equal(stripe.calls.subsCancel.length, 1);
});

test("a member who never bought anything is ok with 0, and Stripe is not asked", async () => {
  for (const wallet of [null, { pk: { S: `WALLET#${SUB}` }, credits: { N: "0" } }]) {
    const { stripe, close } = setup({ wallet });
    assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 0 });
    assert.equal(stripe.calls.subsList.length, 0);
  }
});

test("every status that can still charge is ended, a finished one is left alone", async () => {
  const live = ["active", "trialing", "past_due", "unpaid", "paused", "incomplete"];
  const { stripe, close } = setup({
    subscriptions: [...live, "canceled", "incomplete_expired"].map((status) => subscription({ id: `sub_${status}`, status })),
  });
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: live.length });
  assert.deepEqual(stripe.calls.subsCancel.map((c) => c.id).sort(), live.map((s) => `sub_${s}`).sort());
});

test("another product's subscription and page on the same customer are never touched", async () => {
  const { stripe, close } = setup({
    subscriptions: [
      subscription(),
      subscription({ id: "sub_tagged", metadata: { product: "qdev-studio", userId: SUB } }),
      subscription({ id: "sub_untagged", metadata: {}, lookupKey: "studio_monthly" }),
      subscription({ id: "sub_other_member", userId: "user-1" }),
    ],
    sessions: [openSession({ id: "cs_other", metadata: { product: "qdev-studio" } }), openSession({ id: "cs_none", metadata: {} })],
  });
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 1 });
  assert.deepEqual(stripe.calls.subsCancel.map((c) => c.id), ["sub_1"]);
  assert.deepEqual(stripe.calls.sessionsExpire, []);
});

test("one of ours made by hand, with our price and no metadata, is ended too", async () => {
  const { close } = setup({ subscriptions: [subscription({ metadata: {} })] });
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 1 });
});

test("the plan the wallet follows is ended even on a customer the wallet does not name", async () => {
  const { stripe, close } = setup({
    wallet: row({ subscriptionId: { S: "sub_elsewhere" } }),
    subscriptions: [subscription({ id: "sub_elsewhere", customer: "cus_by_hand" })],
  });
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 1 });
  assert.equal(stripe.subs.get("sub_elsewhere").status, "canceled");
});

test("open pages are closed before the plan is cancelled, for a plan and for credits", async () => {
  const { stripe, close } = setup({
    sessions: [openSession(), openSession({ id: "cs_topup", mode: "payment" }), openSession({ id: "cs_done", status: "complete" })],
  });
  const order = [];
  const { expire } = stripe.checkout.sessions;
  const { cancel } = stripe.subscriptions;
  stripe.checkout.sessions.expire = (id) => (order.push(id), expire(id));
  stripe.subscriptions.cancel = (id, p) => (order.push(id), cancel(id, p));
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 1 });
  assert.deepEqual(order, ["cs_open", "cs_topup", "sub_1"]);
});

test("a page paid while this runs: the plan it made is found and ended", async () => {
  const { stripe, close } = setup({ subscriptions: [], sessions: [openSession()] });
  stripe.checkout.sessions.expire = async (id) => {
    stripe.sessions.set(id, { ...stripe.sessions.get(id), status: "complete" });
    stripe.subs.set("sub_new", subscription({ id: "sub_new" }));
    throw Object.assign(new Error("only open sessions can be expired"), { type: "StripeInvalidRequestError" });
  };
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 1 });
  assert.equal(stripe.subs.get("sub_new").status, "canceled");
});

test("more than a hundred of each are all found", async () => {
  const { stripe, close } = setup({
    subscriptions: Array.from({ length: 230 }, (_, i) => subscription({ id: `sub_${i}` })),
    sessions: Array.from({ length: 120 }, (_, i) => openSession({ id: `cs_${i}` })),
  });
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 230 });
  assert.ok([...stripe.subs.values()].every((s) => s.status === "canceled"));
  assert.ok([...stripe.sessions.values()].every((s) => s.status === "expired"));
});

test("one refusal does not stop the others, and a passing fault is tried again", async () => {
  const { stripe, close } = setup({ subscriptions: ["a", "b", "c"].map((id) => subscription({ id })) });
  const { cancel } = stripe.subscriptions;
  let failures = 1;
  stripe.subscriptions.cancel = async (id, p) => {
    if (id === "b" && failures-- > 0) throw Object.assign(new Error("busy"), { type: "StripeAPIError" });
    return cancel(id, p);
  };
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 3 });
});

test("one that will not end answers not ok; the next call finishes and ends nothing twice", async () => {
  const { stripe, close } = setup({ subscriptions: ["a", "b"].map((id) => subscription({ id })) });
  const { cancel } = stripe.subscriptions;
  stripe.subscriptions.cancel = async (id, p) => {
    if (id === "b") throw Object.assign(new Error("down"), { type: "StripeAPIError", requestId: "req_1" });
    return cancel(id, p);
  };
  const { answer, line } = await refused(() => close({ sub: SUB }));
  assert.equal(answer.error, "stripe_unavailable");
  assert.match(line, /1 cancelled so far; StripeAPIError req_1/);
  assert.equal(stripe.subs.get("a").status, "canceled");

  stripe.subscriptions.cancel = cancel;
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 1 });
  assert.equal(stripe.subs.get("b").status, "canceled");
});

test("already gone counts as ended: one cancelled elsewhere in between, and a deleted customer", async () => {
  const { stripe, close } = setup();
  stripe.subscriptions.cancel = async (id) => {
    stripe.subs.delete(id);
    throw missing(id);
  };
  assert.deepEqual(await close({ sub: SUB }), { ok: true, cancelled: 1 });

  const deleted = setup();
  deleted.stripe.subscriptions.list = async () => Promise.reject(missing("cus_1"));
  deleted.stripe.checkout.sessions.list = async () => Promise.reject(missing("cus_1"));
  assert.deepEqual(await deleted.close({ sub: SUB }), { ok: true, cancelled: 0 });
});

test("Stripe not answering is never read as 'nothing to cancel'", async () => {
  for (const broken of ["subscriptions", "sessions"]) {
    const { stripe, close } = setup();
    const target = broken === "sessions" ? stripe.checkout.sessions : stripe.subscriptions;
    target.list = async () => Promise.reject(Object.assign(new Error("timeout"), { type: "StripeConnectionError" }));
    const { answer } = await refused(() => close({ sub: SUB }));
    assert.equal(answer.error, "stripe_unavailable");
  }
});

test("the wallet not answering is not read as 'no plan'", async () => {
  const { stripe, close } = setup({ ddb: { send: async () => Promise.reject(Object.assign(new Error("x"), { name: "ThrottlingException" })) } });
  const { answer, line } = await refused(() => close({ sub: SUB }));
  assert.equal(answer.error, "wallet_unavailable");
  assert.match(line, /ThrottlingException/);
  assert.equal(stripe.calls.subsList.length, 0);
});

test("AWS accepting a call and never answering ends in an answer, not in a killed function", async () => {
  // A real client against a real socket: the SDK's requestTimeout alone only
  // logs a warning, and a stand-in client would not show that.
  const sockets = new Set();
  const silent = createServer((s) => sockets.add(s));
  await new Promise((resolve) => silent.listen(0, "127.0.0.1", resolve));
  const real = new DynamoDBClient({
    ...AWS_CLIENT_OPTIONS,
    region: "us-east-2",
    endpoint: `http://127.0.0.1:${silent.address().port}`,
    credentials: { accessKeyId: "x", secretAccessKey: "x" },
  });
  try {
    const { close } = setup({ ddb: real });
    const started = Date.now();
    const { answer } = await refused(() =>
      Promise.race([
        close({ sub: SUB }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("still waiting after 4 seconds")), 4000).unref()),
      ])
    );
    assert.equal(answer.error, "wallet_unavailable");
    assert.ok(Date.now() - started < 4000);
    assert.equal(sockets.size, 2, "it asked a second time");
  } finally {
    for (const s of sockets) s.destroy();
    real.destroy();
    silent.close();
  }
});

test("it stops in time to answer, and says so", async () => {
  const { stripe, close } = setup();
  const { answer } = await refused(() => close({ sub: SUB }, { getRemainingTimeInMillis: () => 1000 }));
  assert.equal(answer.error, "out_of_time");
  assert.equal(stripe.calls.subsCancel.length, 0);
});

test("anything that is not a member id is refused before the table is read", async () => {
  const { ddb, close } = setup();
  for (const event of [undefined, null, {}, { sub: "" }, { sub: 7 }, { sub: "a b" }, { sub: "x#y" }, { sub: "a".repeat(129) }]) {
    const { answer } = await refused(() => close(event));
    assert.equal(answer.error, "bad_request");
  }
  assert.equal(ddb.calls.length, 0);
});

test("no email and no key is ever logged, even when Stripe puts one in an error", async () => {
  const { stripe, close } = setup();
  stripe.subscriptions.cancel = async () => {
    throw Object.assign(new Error("Invalid API Key provided: rk_live_abc for buyer@example.com"), { type: "StripeAuthenticationError" });
  };
  const { line } = await refused(() => close({ sub: SUB }));
  assert.doesNotMatch(line, /rk_|sk_|@/);
  assert.match(line, /StripeAuthenticationError/);
});
