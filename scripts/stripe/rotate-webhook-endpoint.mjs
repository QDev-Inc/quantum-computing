#!/usr/bin/env node
/**
 * Create or replace the webhook endpoint: the full required event set, a pinned
 * API version, the signing secret written into Secrets Manager, the function
 * restarted, and PROOF that it verifies the new secret before the old endpoint
 * is switched off. The steps live in lib/webhook.mjs, which provision-sandbox.mjs
 * also uses.
 *
 * THE STEP EVERYONE MISSES, and the reason this is a script and not a runbook
 * paragraph: a warm Lambda caches the signing secret at cold start. Rotating the
 * secret in Secrets Manager does nothing to a running container, which keeps
 * verifying against the OLD secret and rejecting every delivery with a 400.
 * Seen in a sandbox on 2026-08-17: 24 invocations, 2-38ms each, wallet
 * untouched, and not one log line.
 *
 * The keys come from the environment and are never printed, never in argv and
 * never on disk:
 *
 *   STRIPE_API_KEY        what this script uses. Needs write on Webhook Endpoints.
 *   STRIPE_FUNCTION_KEY   what the deployed function will use, when it is a
 *                         different key. A restricted key is the right choice.
 *
 *   QL_AWS_PROFILE=<profile> node scripts/stripe/rotate-webhook-endpoint.mjs \
 *     --expect-account live \
 *     --url <the stack's WebhookUrl output> \
 *     --secret-id quantum-stripe \
 *     --function quantum-stripe \
 *     --aws-account "<AWS account name>" \
 *     --confirm-live
 *
 * --confirm-live is mandatory for a live key and refused with a test one.
 *
 * WHY THE KEY IS STORED TOO. Secrets Manager holds {secretKey, webhookSecret} as
 * one value, so this rewrites both. The key stored is STRIPE_FUNCTION_KEY, or
 * STRIPE_API_KEY when that is a full secret key, and it is proved to belong to
 * --expect-account, in the same mode, BEFORE the endpoint is created. An earlier
 * version read a second key from a password vault with no identity check, and a
 * sandbox rotation stored the LIVE key in the sandbox function.
 *
 * --secret-key-ref <op://...> reads the function's key with the 1Password CLI,
 * for an operator who has it. It gets the same checks.
 */
import { spawnSync } from "node:child_process";
import { resolveAccount, writeTarget } from "./lib/accounts.mjs";
import { assertAccount, die, parseArgs, stripeClient } from "./lib/preamble.mjs";
import { pickFunctionKey, rotateWebhook } from "./lib/webhook.mjs";
import { pinAwsAccount } from "../lib/aws-target.mjs";

const { flag, has } = parseArgs(process.argv.slice(2));
const key = process.env.STRIPE_API_KEY;
const url = flag("--url");
const secretId = flag("--secret-id");
const fnName = flag("--function");
const region = flag("--region") ?? "us-east-2";
const secretKeyRef = flag("--secret-key-ref");
const confirmLive = has("--confirm-live");

if (!key) die(2, "STRIPE_API_KEY is not set. Pass it by environment, never as an argument.");
for (const [v, n] of [[flag("--expect-account"), "--expect-account"], [url, "--url"], [secretId, "--secret-id"], [fnName, "--function"]]) {
  if (!v) die(2, `${n} is required.`);
}
if (/^(sk|rk)_live_/.test(key) && !confirmLive) die(2, "That is a LIVE key. Re-run with --confirm-live if you mean it.");

let expectAccount;
let target;
let handlerKey;
try {
  expectAccount = resolveAccount(flag("--expect-account"));
  target = writeTarget({ key, expectAccount, apply: !confirmLive, confirmLive });
  handlerKey = pickFunctionKey({ apiKey: key, functionKey: functionKeyFromOperator() });
} catch (err) {
  die(2, err.message);
}
// The live and sandbox stacks may share one AWS account and differ by one word.
for (const name of [secretId, fnName]) {
  if (/sandbox/.test(name) !== (target.mode === "sandbox")) {
    die(2, `REFUSING: this is a ${target.mode} rotation and "${name}" is not a ${target.mode} name.`);
  }
}

function functionKeyFromOperator() {
  if (!secretKeyRef) return process.env.STRIPE_FUNCTION_KEY;
  const read = spawnSync("op", ["read", secretKeyRef], { encoding: "utf8" });
  if (read.status !== 0 || !read.stdout.trim()) throw new Error(`could not read ${secretKeyRef} from 1Password`);
  return read.stdout.trim();
}

// WHICH AWS ACCOUNT, before Stripe or AWS is changed.
pinAwsAccount({ accountName: flag("--aws-account") });

const client = stripeClient(key);
const report = (verb, what) => console.log(`  ${verb.padEnd(9)} ${what}`);

try {
  const account = await assertAccount(client, expectAccount, "Refusing to write.");
  // The other key's identity is asserted too, not inherited from the first.
  if (handlerKey.separate) {
    await assertAccount(stripeClient(handlerKey.key), expectAccount, "Refusing to store the function's key.");
  }
  console.log(
    `\n  Rotating ${account.id} (${account.settings?.dashboard?.display_name ?? "?"})  ${target.mode === "live" ? "*** LIVE ***" : "[sandbox]"}\n`
  );
  await rotateWebhook({ client, url, secretId, region, fnName, functionKey: handlerKey.key, report });
} catch (err) {
  die(1, `\n  ${err.message}\n`);
}

console.log(`\n  Rotation complete. Verify with:`);
console.log(`    make stripe-parity ACCOUNT=${target.mode} ENDPOINT=${url}\n`);
