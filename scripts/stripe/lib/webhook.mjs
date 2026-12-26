/**
 * Replace a webhook endpoint and prove the deployed function accepts the new
 * signing secret before the old endpoint is switched off.
 *
 * One copy, because it was two. provision-sandbox.mjs used to store a new
 * signing secret and stop there, which left a warm function checking signatures
 * against the old one and answering every delivery with a 400.
 * rotate-webhook-endpoint.mjs knew better. Both call this now.
 *
 * `api_version` can be set only when an endpoint is created, and a new endpoint
 * always means a new signing secret, so repinning is a rotation whether anyone
 * wanted one or not.
 *
 * The signing secret is never printed, never in argv and never on disk. It lives
 * in this process and in the `aws` child it is piped to.
 */
import { createHmac } from "node:crypto";
import { spawnSync } from "node:child_process";
import { REQUIRED_WEBHOOK_EVENTS, STRIPE_API_VERSION } from "../../../lambda/stripe/catalog.mjs";
import { putSecretJson } from "./preamble.mjs";

const REQUIRED = [...REQUIRED_WEBHOOK_EVENTS].sort();

/** Every enabled endpoint at `url`. A rotation that stopped halfway leaves two. */
export function enabledAt(endpoints, url) {
  return endpoints.filter((e) => e.url === url && e.status === "enabled");
}

/**
 * Is there nothing to do? Exactly one enabled endpoint, with the nine events and
 * the pinned version, whose signing secret the function was once PROVED to hold.
 * Without that last mark, a run that died between creating the endpoint and
 * storing its secret would look finished to the next one.
 */
export function endpointIsCurrent(endpoints) {
  const [endpoint] = endpoints;
  return (
    endpoints.length === 1 &&
    endpoint.metadata?.proved === "true" &&
    endpoint.api_version === STRIPE_API_VERSION &&
    JSON.stringify([...endpoint.enabled_events].sort()) === JSON.stringify(REQUIRED)
  );
}

/**
 * Which key the deployed function will authenticate to Stripe with.
 *
 * STRIPE_FUNCTION_KEY when it is set: that is how a restricted key reaches the
 * function while the operator runs the script with a wider one. Otherwise
 * STRIPE_API_KEY, but only when it is a full secret key. A restricted
 * STRIPE_API_KEY is an operator's key, cut down to products and webhooks, and
 * storing it unasked would leave the function unable to open a Checkout page.
 *
 * Throws a message, never the key. The caller still has to prove which account a
 * separate function key belongs to.
 */
export function pickFunctionKey({ apiKey, functionKey }) {
  const live = (k) => /^(?:sk|rk)_live_/.test(k);
  if (!functionKey) {
    if (/^sk_(?:live|test)_/.test(apiKey)) return { key: apiKey, separate: false };
    throw new Error(
      "STRIPE_API_KEY is a restricted key, and nothing says which key the function should use. " +
        "Put the function's own key in the STRIPE_FUNCTION_KEY environment variable (it may be a restricted key too)."
    );
  }
  if (!/^(?:sk|rk)_(?:live|test)_/.test(functionKey)) {
    throw new Error("the function's key is not a Stripe secret key (sk_ or rk_).");
  }
  if (live(functionKey) !== live(apiKey)) {
    throw new Error(
      `the function's key is a ${live(functionKey) ? "LIVE" : "test"} key and STRIPE_API_KEY is a ` +
        `${live(apiKey) ? "LIVE" : "test"} key. Both must be for the same account and mode.`
    );
  }
  return { key: functionKey, separate: true };
}

/** Force new containers. A warm one holds the OLD signing secret until this happens. */
export function recycleFunction({ fnName, region, spawnSyncImpl = spawnSync }) {
  const upd = spawnSyncImpl(
    "aws",
    ["lambda", "update-function-configuration", "--region", region, "--function-name", fnName,
     "--description", `webhook secret rotated ${new Date().toISOString()}`, "--output", "text", "--query", "LastModified"],
    { encoding: "utf8" }
  );
  if (upd.status !== 0) throw new Error(`could not recycle ${fnName}: ${upd.stderr || upd.error?.message}`);
  spawnSyncImpl("aws", ["lambda", "wait", "function-updated", "--region", region, "--function-name", fnName]);
}

/**
 * Send one correctly signed event of a type the handler ignores. A 2xx means the
 * deployed function verified a signature made with this secret. Nothing is
 * written and no money moves.
 */
export async function probeEndpoint({ url, secret, fetchImpl = fetch }) {
  const body = JSON.stringify({
    id: `evt_rotation_probe_${Date.now()}`,
    object: "event",
    type: "rotation.probe",
    api_version: STRIPE_API_VERSION,
    data: { object: {} },
  });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Stripe-Signature": `t=${t},v1=${sig}` },
    body,
  });
  return { status: res.status, text: (await res.text()).slice(0, 120) };
}

/**
 * Create the replacement, store both halves of the secret, recycle, probe, and
 * only then disable the old endpoint. Throws at the first failure, and until the
 * probe passes the old endpoint stays enabled.
 *
 * Every reason to stop that can be known in advance must be checked BEFORE this
 * is called: Stripe returns the signing secret once, when the endpoint is made.
 */
export async function rotateWebhook({
  client, url, secretId, region, fnName, functionKey, report,
  storeImpl = putSecretJson, recycleImpl = recycleFunction, probeImpl = probeEndpoint,
  sleepImpl = (ms) => new Promise((r) => setTimeout(r, ms)), attempts = 6,
}) {
  const olds = enabledAt(await client.listAll("webhook_endpoints"), url);
  if (olds.length === 0) report("found", "no existing endpoint at that url");
  for (const old of olds) {
    report("found", `${old.id} (${old.enabled_events.length} events, api_version ${old.api_version ?? "NULL"})`);
  }

  const form = new URLSearchParams({ url, api_version: STRIPE_API_VERSION, description: "quantum-stripe (scripts/stripe)" });
  for (const e of REQUIRED) form.append("enabled_events[]", e);
  const created = await client.post("webhook_endpoints", form);
  if (!created.secret) throw new Error("Stripe returned no signing secret on create; stopping before anything is retired.");
  report("created", `${created.id} (${REQUIRED.length} events, pinned ${created.api_version})`);

  // The existing secret is never read. Neither half is ever printed.
  await storeImpl({ secretId, region, payload: { secretKey: functionKey, webhookSecret: created.secret } });
  report("stored", `signing secret -> secretsmanager:${secretId} (never printed)`);

  recycleImpl({ fnName, region });
  report("recycled", `${fnName} (warm containers hold the OLD secret until this happens)`);

  let proved = null;
  for (let attempt = 1; attempt <= attempts && !proved; attempt++) {
    const r = await probeImpl({ url, secret: created.secret });
    if (r.status >= 200 && r.status < 300) proved = r;
    else {
      report("probe", `attempt ${attempt}: HTTP ${r.status} ${r.text}`);
      if (attempt < attempts) await sleepImpl(5000);
    }
  }
  if (!proved) {
    throw new Error(
      `PROBE FAILED. The function is NOT verifying against the new secret.\n` +
        `  The OLD endpoint (${olds.map((e) => e.id).join(", ") || "n/a"}) has deliberately been left ENABLED.\n` +
        `  Investigate, then re-run. Do not disable the old endpoint by hand.`
    );
  }
  report("probe", `HTTP ${proved.status}: the deployed function verifies the new secret`);
  await client.post(`webhook_endpoints/${created.id}`, { "metadata[proved]": "true" });

  for (const old of olds) {
    // Disabled, not deleted.
    await client.post(`webhook_endpoints/${old.id}`, { disabled: "true" });
    report("disabled", `${old.id} (kept, not deleted)`);
  }
  return created.id;
}
