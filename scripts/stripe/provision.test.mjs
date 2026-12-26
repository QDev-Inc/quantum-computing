// Setting up the catalog and the portal, against a small in-memory Stripe.
//
// This code will create the live prices. What must hold: a dry run writes
// nothing, a second run writes nothing, and what it builds is what the handler
// sells and what the parity check accepts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CATALOG } from "../../lambda/stripe/catalog.mjs";
import { StripeHttpError } from "./lib/preamble.mjs";
import { auditDescription, productIssues, tierPrices } from "./lib/parity-rules.mjs";
import { findPortal, portalForm, portalIssues } from "./lib/portal.mjs";
import { PRODUCTS, productFor } from "./lib/products.mjs";
import { provisionCatalog, wantedPrices } from "./lib/provision.mjs";

const TIERS = tierPrices(readFileSync(new URL("../../web/src/lib/pricing.ts", import.meta.url), "utf8"));

/** `a[b][c]=v` and `a[]=v` into nested objects, with "true"/"false" as booleans. */
function decode(form) {
  const out = {};
  for (const [k, raw] of form instanceof URLSearchParams ? form : Object.entries(form)) {
    const value = raw === "true" ? true : raw === "false" ? false : raw;
    const list = k.endsWith("[]");
    const path = k.replace(/\[\]$/, "").replace(/\]/g, "").split("[");
    const last = path.pop();
    const at = path.reduce((o, part) => (o[part] ??= {}), out);
    at[last] = list ? [...(at[last] ?? []), value] : value;
  }
  return out;
}

function fakeStripe() {
  const db = { products: new Map(), prices: new Map(), portals: new Map() };
  const posts = [];
  let n = 0;
  const merge = (map, id, fields) => map.set(id, { ...map.get(id), ...fields }).get(id);
  return {
    db,
    posts,
    subscribedTo: new Set(),
    async get(path) {
      const price = /^subscriptions\?price=([^&]+)/.exec(path)?.[1];
      if (price) return { data: this.subscribedTo.has(price) ? [{ id: "sub_1" }] : [] };
      const id = path.replace("products/", "");
      if (!db.products.has(id)) throw new StripeHttpError("No such product", { status: 404 });
      return db.products.get(id);
    },
    async listAll(path) {
      const map = path.startsWith("prices") ? db.prices : db.portals;
      return [...map.values()].filter((o) => o.active || !path.includes("active=true"));
    },
    async post(path, form) {
      const f = decode(form);
      posts.push([path, f]);
      const [kind, id] = path.startsWith("billing_portal/")
        ? ["portals", path.split("/")[2]]
        : path.split("/");
      if (kind === "products") return merge(db.products, id ?? f.id, { active: true, ...f });
      if (kind === "portals") {
        const pid = id ?? `bpc_${++n}`;
        return merge(db.portals, pid, { id: pid, active: true, ...f });
      }
      if (id) return merge(db.prices, id, f);
      const pid = `price_${++n}`;
      if (f.transfer_lookup_key) for (const p of db.prices.values()) if (p.lookup_key === f.lookup_key) p.lookup_key = null;
      return merge(db.prices, pid, { ...f, id: pid, active: true, unit_amount: Number(f.unit_amount) });
    },
  };
}

const run = async (client, write = true) => {
  const log = [];
  const portalId = await provisionCatalog({ client, tiers: TIERS, write, report: (verb, what) => log.push(`${verb} ${what}`) });
  return { log, portalId };
};

test("a dry run on an empty account names every object and writes none", async () => {
  const client = fakeStripe();
  const { log, portalId } = await run(client, false);
  assert.deepEqual(client.posts, []);
  assert.equal(portalId, null);
  assert.equal(log.length, Object.keys(PRODUCTS).length + Object.keys(CATALOG).length + 1);
  assert.ok(log.every((l) => l.startsWith("would create")), log.join("\n"));
});

test("an empty account ends up with exactly what the handler sells", async () => {
  const client = fakeStripe();
  const { portalId } = await run(client);

  assert.ok(client.db.products.has("ql_credits"), "a custom top-up names this literal id");
  const active = [...client.db.prices.values()].filter((p) => p.active);
  assert.deepEqual(active.map((p) => p.lookup_key).sort(), Object.keys(CATALOG).sort());
  for (const p of active) {
    const spec = CATALOG[p.lookup_key];
    assert.equal(p.currency, "usd");
    assert.equal(p.product, productFor(spec));
    if (spec.mode === "subscription") {
      assert.deepEqual(p.recurring, { interval: "month" });
      assert.equal(p.unit_amount, TIERS[p.lookup_key].usd * 100);
    } else {
      assert.equal(p.recurring, undefined);
      assert.equal(p.unit_amount, spec.credits, "1 credit is 1 cent");
    }
  }
  assert.deepEqual(portalIssues(client.db.portals.get(portalId)), []);
});

test("a second run writes nothing and prints the same portal id", async () => {
  const client = fakeStripe();
  const first = await run(client);
  client.posts.length = 0;
  const second = await run(client);
  assert.deepEqual(client.posts, []);
  assert.equal(second.portalId, first.portalId);
  assert.ok(second.log.every((l) => l.startsWith("ok ")), second.log.join("\n"));
});

test("a wrong amount is replaced by a new price that takes the lookup key, and the old one is retired", async () => {
  const client = fakeStripe();
  await run(client);
  const old = [...client.db.prices.values()].find((p) => p.lookup_key === "ql_plus_monthly");
  old.unit_amount += 100;
  await run(client);
  const holders = [...client.db.prices.values()].filter((p) => p.lookup_key === "ql_plus_monthly");
  assert.equal(holders.length, 1);
  assert.notEqual(holders[0].id, old.id);
  assert.equal(holders[0].unit_amount, TIERS.ql_plus_monthly.usd * 100);
  assert.equal(client.db.prices.get(old.id).active, false);
});

test("a plan's price is never replaced while somebody is subscribed on it", async () => {
  // The new price takes the lookup key, and the webhook finds a member's plan by
  // that key: they would be charged every month and get nothing.
  for (const archived of [false, true]) {
    const client = fakeStripe();
    await run(client);
    const old = [...client.db.prices.values()].find((p) => p.lookup_key === "ql_plus_monthly");
    old.unit_amount += 100;
    old.active = !archived;
    client.subscribedTo.add(old.id);
    client.posts.length = 0;
    await assert.rejects(() => run(client), /ql_plus_monthly is still billing.*get no credits/s);
    await assert.rejects(() => run(client, false), /still billing/, "the dry run must say so too");
    assert.deepEqual(client.posts, []);
    assert.equal(old.lookup_key, "ql_plus_monthly");
  }
});

test("an archived price with the right terms is opened again, not replaced", async () => {
  const client = fakeStripe();
  await run(client);
  const price = [...client.db.prices.values()].find((p) => p.lookup_key === "ql_pro_monthly");
  price.active = false;
  client.subscribedTo.add(price.id);
  client.posts.length = 0;
  await run(client);
  assert.deepEqual(client.posts, [[`prices/${price.id}`, { active: true }]]);
});

test("an edited product description is put back", async () => {
  const client = fakeStripe();
  await run(client);
  client.db.products.get("ql_pro").description = "Real quantum hardware runs.";
  await run(client);
  assert.equal(client.db.products.get("ql_pro").description, PRODUCTS.ql_pro.description);
});

test("only a 404 means a product is missing; a throttle stops the run", async () => {
  const client = fakeStripe();
  client.get = async () => {
    throw new StripeHttpError("Too many requests", { status: 429 });
  };
  await assert.rejects(() => run(client), /Too many requests/);
  assert.deepEqual(client.posts, []);
});

test("an unreadable published price stops the prices before any is created", async () => {
  assert.throws(() => wantedPrices({}), /could not resolve an amount/);
});

test("plan changes switched on in the Dashboard are found, and switched off again", async () => {
  const client = fakeStripe();
  const { portalId } = await run(client);
  client.db.portals.get(portalId).features.subscription_update.enabled = true;
  assert.match(portalIssues(client.db.portals.get(portalId)).join(), /plan or quantity changes are switched ON/);
  const again = await run(client);
  assert.equal(again.portalId, portalId, "it must update its own configuration, not make another");
  assert.deepEqual(portalIssues(client.db.portals.get(portalId)), []);
});

test("another product's portal configuration is left alone", async () => {
  const client = fakeStripe();
  client.db.portals.set("bpc_shop", { id: "bpc_shop", active: true, is_default: true, metadata: {}, features: {} });
  const { portalId } = await run(client);
  assert.notEqual(portalId, "bpc_shop");
  assert.deepEqual(client.db.portals.get("bpc_shop").features, {});
});

test("two configurations tagged for Learn are an error, not a choice", () => {
  const tagged = (id) => ({ id, active: true, metadata: { ql_portal: "learn" } });
  assert.throws(() => findPortal([tagged("bpc_1"), tagged("bpc_2")]), /bpc_1, bpc_2/);
  assert.equal(findPortal([{ ...tagged("bpc_1"), active: false }, tagged("bpc_2")]).id, "bpc_2");
  assert.equal(findPortal([]), null);
});

test("the portal form asks for exactly the launch settings", () => {
  const { features } = decode(portalForm());
  assert.deepEqual(features, {
    subscription_cancel: { enabled: true, mode: "at_period_end", proration_behavior: "none" },
    payment_method_update: { enabled: true },
    invoice_history: { enabled: true },
    customer_update: { enabled: true, allowed_updates: ["email"] },
    subscription_update: { enabled: false },
  });
});

test("every CATALOG entry has a product, and every description passes the audit it will face", () => {
  for (const [lookup, spec] of Object.entries(CATALOG)) {
    const product = PRODUCTS[productFor(spec)];
    assert.ok(product, `${lookup} has no product`);
    assert.deepEqual(auditDescription(product.description, spec.credits), []);
    assert.deepEqual(productIssues({ ...product, active: true }, product), []);
  }
  assert.throws(() => productFor({ mode: "subscription", tier: "team" }), /no Stripe product/);
});
