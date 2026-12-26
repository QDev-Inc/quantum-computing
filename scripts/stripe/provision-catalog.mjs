#!/usr/bin/env node
/**
 * Set up what Learn sells in Stripe: three products, one price per CATALOG
 * lookup key, and Learn's billing portal configuration. Runs against the
 * sandbox or live, and is a DRY RUN unless told to write.
 *
 * The key is read from the STRIPE_API_KEY environment variable. Set it without
 * typing it on a command line (lambda/stripe/README.md shows how).
 *
 *   node scripts/stripe/provision-catalog.mjs --expect-account sandbox            # dry run
 *   node scripts/stripe/provision-catalog.mjs --expect-account sandbox --apply    # write
 *   node scripts/stripe/provision-catalog.mjs --expect-account live               # dry run
 *   node scripts/stripe/provision-catalog.mjs --expect-account live --confirm-live
 *
 * Before a write to live: the same run has passed in the sandbox, and the
 * founder has read the live dry run and approved it.
 *
 * WHAT IT CREATES
 *   - product `ql_credits`, with that LITERAL id: a custom top-up names it, and
 *     fails in any account without it;
 *   - products `ql_plus` and `ql_pro`;
 *   - one active price per lookup key. Prices are immutable in Stripe, so a
 *     changed amount is a new price that takes over the lookup key. It refuses
 *     to do that while anyone is subscribed on the old one;
 *   - one billing portal configuration, found again by its metadata tag. The run
 *     prints its id, which the billing stack needs.
 *
 * It is safe to run again: it writes only differences. It never touches AWS and
 * never touches the webhook; rotate-webhook-endpoint.mjs does that.
 *
 * A restricted key needs write on Products, Prices and Customer portal, read on
 * Subscriptions, and must be able to read the account's own id.
 *
 * Exit 0 = done, 1 = refused or failed, 2 = usage error.
 */
import { readFileSync } from "node:fs";
import { resolveAccount, writeTarget } from "./lib/accounts.mjs";
import { tierPrices } from "./lib/parity-rules.mjs";
import { assertAccount, die, parseArgs, stripeClient } from "./lib/preamble.mjs";
import { provisionCatalog } from "./lib/provision.mjs";

const { flag, has } = parseArgs(process.argv.slice(2));
const key = process.env.STRIPE_API_KEY;
if (!key) die(2, "STRIPE_API_KEY is not set. Pass it by environment, never as an argument.");

let expectAccount;
let target;
try {
  expectAccount = resolveAccount(flag("--expect-account"));
  if (!expectAccount) die(2, "--expect-account live|sandbox is required. This script writes; it will not guess.");
  target = writeTarget({ key, expectAccount, apply: has("--apply"), confirmLive: has("--confirm-live") });
} catch (err) {
  die(2, err.message);
}

const client = stripeClient(key);
try {
  const account = await assertAccount(client, expectAccount, "Refusing to write.");
  console.log(
    `\n  ${account.id} (${account.settings?.dashboard?.display_name ?? "?"})  ` +
      `${target.mode === "live" ? "*** LIVE ***" : "[sandbox]"}  ${target.write ? "WRITING" : "[DRY RUN: nothing will be written]"}\n`
  );

  const tiers = tierPrices(readFileSync(new URL("../../web/src/lib/pricing.ts", import.meta.url), "utf8"));
  const portalId = await provisionCatalog({
    client,
    tiers,
    write: target.write,
    report: (verb, what) => console.log(`  ${verb.padEnd(13)} ${what}`),
  });

  if (portalId) console.log(`\n  Billing portal configuration: ${portalId}`);
  if (!target.write) {
    console.log(`\n  Dry run. To write: add ${target.mode === "live" ? "--confirm-live" : "--apply"}.\n`);
  } else {
    console.log(`\n  Done. Check it with: node scripts/stripe/check-catalog-parity.mjs --expect-account ${flag("--expect-account")}\n`);
  }
} catch (err) {
  die(1, `\n  ${err.message}\n`);
}
