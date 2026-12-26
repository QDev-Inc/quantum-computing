#!/usr/bin/env node
/**
 * Build the whole Stripe SANDBOX in one run: the catalog and portal that
 * provision-catalog.mjs sets up, and, once the sandbox stack is deployed, its
 * webhook endpoint. Payment changes are exercised there, against a real Stripe
 * and real webhook deliveries, before they touch real money.
 *
 * It refuses any live key, any account but the recorded sandbox, and runs at all
 * only once SANDBOX_ACCOUNT is recorded in scripts/stripe/lib/accounts.mjs.
 *
 *   node scripts/stripe/provision-sandbox.mjs --expect-account sandbox --dry-run
 *   node scripts/stripe/provision-sandbox.mjs --expect-account sandbox
 *
 *   QL_AWS_PROFILE=<profile> node scripts/stripe/provision-sandbox.mjs \
 *     --expect-account sandbox \
 *     --webhook-url <the sandbox stack's WebhookUrl output> \
 *     --secret-id quantum-stripe-sandbox \
 *     --function quantum-stripe-sandbox \
 *     --aws-account "<AWS account name>"
 *
 * The Stripe key comes from the STRIPE_API_KEY environment variable, and the
 * function's own key from STRIPE_FUNCTION_KEY when it is a different one.
 *
 * Safe to re-run. An endpoint with the nine events and the pinned version, once
 * proved against the function, is left alone. Otherwise it goes through the same
 * rotation live uses (lib/webhook.mjs): the function is restarted and proved
 * against the new signing secret before the old endpoint is switched off.
 */
import { readFileSync } from "node:fs";
import { resolveAccount, writeTarget } from "./lib/accounts.mjs";
import { tierPrices } from "./lib/parity-rules.mjs";
import { assertAccount, die, parseArgs, stripeClient } from "./lib/preamble.mjs";
import { provisionCatalog } from "./lib/provision.mjs";
import { enabledAt, endpointIsCurrent, pickFunctionKey, rotateWebhook } from "./lib/webhook.mjs";
import { pinAwsAccount } from "../lib/aws-target.mjs";

const { flag, has } = parseArgs(process.argv.slice(2));
const dryRun = has("--dry-run");
const key = process.env.STRIPE_API_KEY;
const webhookUrl = flag("--webhook-url");
const secretId = flag("--secret-id");
const fnName = flag("--function");
const region = flag("--region") ?? "us-east-2";

if (!key) die(2, "STRIPE_API_KEY is not set. Pass it by environment, never as an argument.");
if (/^(sk|rk)_live_/.test(key)) die(2, "REFUSING: that is a LIVE key. This script only ever provisions a sandbox.");

let expectAccount;
let handlerKey;
try {
  expectAccount = resolveAccount(flag("--expect-account"));
  if (!expectAccount) die(2, "--expect-account sandbox is required. This script writes; it will not guess.");
  writeTarget({ key, expectAccount, apply: !dryRun });
  if (webhookUrl) handlerKey = pickFunctionKey({ apiKey: key, functionKey: process.env.STRIPE_FUNCTION_KEY });
} catch (err) {
  die(2, err.message);
}
if (webhookUrl && !dryRun) {
  if (!secretId) die(2, "--webhook-url requires --secret-id (where the signing secret goes).");
  if (!fnName) die(2, "--webhook-url requires --function (it must be restarted to read the new secret).");
  // The names differ from the live stack's by one word, in what may be one
  // account. A sandbox run has no business near the live ones.
  for (const name of [secretId, fnName]) {
    if (!/sandbox/.test(name)) die(2, `REFUSING: "${name}" does not look like a sandbox name.`);
  }
  // Only a run that writes the signing secret touches AWS.
  pinAwsAccount({ accountName: flag("--aws-account") });
}

const client = stripeClient(key);
const report = (verb, what) => console.log(`  ${verb.padEnd(13)} ${what}`);

try {
  const account = await assertAccount(client, expectAccount, "Refusing to write.");
  if (handlerKey?.separate) {
    await assertAccount(stripeClient(handlerKey.key), expectAccount, "Refusing to store the function's key.");
  }
  console.log(
    `\n  Provisioning ${account.id} (${account.settings?.dashboard?.display_name ?? "?"})` +
      `${dryRun ? "  [DRY RUN: nothing will be written]" : ""}\n`
  );

  const tiers = tierPrices(readFileSync(new URL("../../web/src/lib/pricing.ts", import.meta.url), "utf8"));
  const portalId = await provisionCatalog({ client, tiers, write: !dryRun, report });
  if (portalId) console.log(`\n  Billing portal configuration: ${portalId}\n`);

  if (!webhookUrl) {
    console.log(`\n  No --webhook-url given, so the endpoint was skipped. The catalog is set up.`);
  } else {
    const current = enabledAt(await client.listAll("webhook_endpoints"), webhookUrl);
    if (endpointIsCurrent(current)) report("ok", `webhook ${current[0].id}`);
    else if (dryRun) report("would create", `webhook ${webhookUrl}`);
    else await rotateWebhook({ client, url: webhookUrl, secretId, region, fnName, functionKey: handlerKey.key, report });
  }
} catch (err) {
  die(1, `\n  ${err.message}\n`);
}

console.log(`\n  Done. Check it with:  make stripe-parity ACCOUNT=sandbox ENDPOINT=<the WebhookUrl output>\n`);
