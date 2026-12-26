/**
 * Create what Learn sells in a Stripe account: products, prices and the billing
 * portal configuration. Shared by provision-catalog.mjs (sandbox or live) and
 * provision-sandbox.mjs, so the sandbox is built by the code that builds live.
 *
 * Every step reads first and writes only a difference, so a second run writes
 * nothing. With `write: false` it reports the same steps and sends only GETs.
 * The caller has already proved the account and the mode.
 */
import { CATALOG } from "../../../lambda/stripe/catalog.mjs";
import { priceNeedsReplacing } from "./parity-rules.mjs";
import { findPortal, portalForm, portalIssues } from "./portal.mjs";
import { PRODUCTS, productFor } from "./products.mjs";

/** `report(verb, what)`: verbs are "ok", or what was done, or "would ...". */
export async function provisionProducts({ client, write, report }) {
  for (const [id, spec] of Object.entries(PRODUCTS)) {
    let existing = null;
    try {
      existing = await client.get(`products/${id}`);
    } catch (err) {
      // ONLY a genuine 404 means "not there". Anything else would turn a
      // throttle into a create attempt against an id that already exists.
      if (err.status !== 404) throw err;
    }
    if (!existing) {
      if (write) await client.post("products", { id, name: spec.name, description: spec.description });
      report(write ? "created" : "would create", `product ${id}: ${spec.description}`);
    } else if (existing.description !== spec.description || existing.name !== spec.name || !existing.active) {
      if (write) {
        await client.post(`products/${id}`, { name: spec.name, description: spec.description, active: "true" });
      }
      report(write ? "updated" : "would update", `product ${id}: ${spec.description}`);
    } else {
      report("ok", `product ${id}`);
    }
  }
}

/** What each CATALOG entry must cost, in cents. `tiers` is tierPrices(pricing.ts). */
export function wantedPrices(tiers) {
  return Object.entries(CATALOG).map(([lookup, spec]) => {
    const recurring = spec.mode === "subscription";
    // Subscriptions bill the published monthly price. A top-up costs its credit
    // count exactly, because 1 credit is pegged to 1 cent.
    const amount = recurring ? Math.round(tiers[lookup]?.usd * 100) : spec.credits;
    if (!Number.isFinite(amount)) throw new Error(`${lookup}: could not resolve an amount from pricing.ts`);
    return { lookup, amount, recurring, product: productFor(spec) };
  });
}

/**
 * The webhook reads a member's plan from the lookup_key of the price they are
 * on, and a new price TAKES the key from the old one. Anyone still subscribed on
 * the old price would then pay each month and receive no credits. So a plan's
 * price is never replaced under a subscriber.
 */
async function refuseToStrandSubscribers(client, price, lookup) {
  const page = await client.get(`subscriptions?price=${price.id}&limit=1`); // leaves out cancelled ones
  if (page.data?.length) {
    throw new Error(
      `${lookup} is still billing at least one subscription on ${price.id}. A new price would take its lookup key, ` +
        "and those members would be charged and get no credits. Move or end those subscriptions first. Nothing was written to prices.",
    );
  }
}

export async function provisionPrices({ client, tiers, write, report }) {
  const wanted = wantedPrices(tiers); // throws before the first write
  // Every page. A price missing from a truncated first page reads as absent, and
  // the create below would then move the lookup key off a price never seen. The
  // archived ones are read too, because an archived price keeps its lookup key.
  const byLookup = new Map((await client.listAll("prices")).filter((p) => p.lookup_key).map((p) => [p.lookup_key, p]));

  const plan = wanted.map((want) => {
    const current = byLookup.get(want.lookup);
    const replace = priceNeedsReplacing(current, want);
    return { want, current, replace, reopen: !replace && current.active === false };
  });
  for (const { want, current, replace } of plan) {
    if (replace && current && want.recurring) await refuseToStrandSubscribers(client, current, want.lookup);
  }

  for (const { want, current, replace, reopen } of plan) {
    const { lookup, amount, recurring, product } = want;
    if (reopen) {
      if (write) await client.post(`prices/${current.id}`, { active: "true" });
      report(write ? "reactivated" : "would reopen", `price ${lookup} (${current.id})`);
      continue;
    }
    if (!replace) {
      report("ok", `price ${lookup} (${amount}c)`);
      continue;
    }
    const what = `price ${lookup}: ${amount}c${recurring ? " a month" : ""} on ${product}`;
    if (!write) {
      report(current ? "would replace" : "would create", what);
      continue;
    }
    // Prices are immutable in Stripe, so a change is a new price that takes the
    // lookup key with it, and then the old one is switched off.
    const form = { currency: "usd", product, unit_amount: String(amount), lookup_key: lookup, transfer_lookup_key: "true" };
    if (recurring) form["recurring[interval]"] = "month";
    const created = await client.post("prices", form);
    report(current ? "replaced" : "created", `${what} (${created.id})`);
    if (current && current.active !== false) {
      await client.post(`prices/${current.id}`, { active: "false" });
      report("retired", `price ${current.id} (superseded)`);
    }
  }
}

/** Returns the configuration's id, or null on a dry run that would create it. */
export async function provisionPortal({ client, write, report }) {
  const existing = findPortal(await client.listAll("billing_portal/configurations?active=true"));
  if (!existing) {
    if (!write) {
      report("would create", "billing portal configuration (cancel at period end, card, invoices, email; no plan changes)");
      return null;
    }
    const created = await client.post("billing_portal/configurations", portalForm());
    report("created", `billing portal configuration ${created.id}`);
    return created.id;
  }
  const issues = portalIssues(existing);
  if (issues.length === 0) {
    report("ok", `billing portal configuration ${existing.id}`);
    return existing.id;
  }
  if (write) await client.post(`billing_portal/configurations/${existing.id}`, portalForm());
  report(write ? "updated" : "would update", `billing portal configuration ${existing.id}: ${issues.join("; ")}`);
  return existing.id;
}

export async function provisionCatalog({ client, tiers, write, report }) {
  await provisionProducts({ client, write, report });
  await provisionPrices({ client, tiers, write, report });
  return provisionPortal({ client, write, report });
}
