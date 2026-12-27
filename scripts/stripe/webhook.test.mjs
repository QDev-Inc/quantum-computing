// The webhook rotation, with every effect stubbed. Its promises: the old endpoint
// stays on until the function is proved against the new secret, the right key is
// stored, and the signing secret is never printed.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { REQUIRED_WEBHOOK_EVENTS, STRIPE_API_VERSION } from "../../lambda/stripe/catalog.mjs";
import {
  enabledAt,
  endpointIsCurrent,
  pickFunctionKey,
  probeEndpoint,
  recycleFunction,
  rotateWebhook,
} from "./lib/webhook.mjs";

const URL_ = "https://api.example/webhook";
const SECRET = "whsec_new";
const good = {
  id: "we_old",
  url: URL_,
  status: "enabled",
  api_version: STRIPE_API_VERSION,
  enabled_events: [...REQUIRED_WEBHOOK_EVENTS],
  metadata: { proved: "true" },
};

/** Runs a rotation and records the order of everything it did. */
async function rotate({ existing = [good], probes = [200], storeFails = false } = {}) {
  const did = [];
  const printed = [];
  let stored = null;
  const client = {
    listAll: async () => existing,
    post: async (path, form) => {
      const f = form instanceof URLSearchParams ? form : new URLSearchParams(form);
      if (path === "webhook_endpoints") {
        did.push("create");
        assert.deepEqual(f.getAll("enabled_events[]").sort(), [...REQUIRED_WEBHOOK_EVENTS].sort());
        assert.equal(f.get("api_version"), STRIPE_API_VERSION);
        return { id: "we_new", secret: SECRET, api_version: STRIPE_API_VERSION };
      }
      did.push(`${path.split("/")[1]} ${f.toString()}`);
      return {};
    },
  };
  const error = await rotateWebhook({
    client,
    url: URL_,
    secretId: "quantum-stripe-sandbox",
    region: "us-east-2",
    fnName: "fn",
    functionKey: "rk_test_fn",
    report: (verb, what) => printed.push(`${verb} ${what}`),
    storeImpl: async (x) => {
      if (storeFails) throw new Error("aws exited 254");
      did.push("store");
      stored = x;
    },
    recycleImpl: () => did.push("recycle"),
    probeImpl: async ({ secret }) => {
      assert.equal(secret, SECRET);
      did.push("probe");
      return { status: probes.length > 1 ? probes.shift() : probes[0], text: "" };
    },
    sleepImpl: async () => {},
    attempts: 3,
  }).then(() => null, (e) => e);
  assert.doesNotMatch(printed.join("\n") + (error?.message ?? ""), /whsec_|rk_test/, "a secret was printed");
  return { did, stored, error };
}

test("the old endpoint is disabled last, after the function is recycled and proved", async () => {
  const { did, stored, error } = await rotate();
  assert.equal(error, null);
  assert.deepEqual(did, ["create", "store", "recycle", "probe", "we_new metadata%5Bproved%5D=true", "we_old disabled=true"]);
  assert.deepEqual(stored.payload, { secretKey: "rk_test_fn", webhookSecret: SECRET });
});

test("a slow restart is waited out", async () => {
  const { did, error } = await rotate({ probes: [400, 400, 200] });
  assert.equal(error, null);
  assert.equal(did.filter((d) => d === "probe").length, 3);
});

test("a function that never verifies the new secret leaves the old endpoint on", async () => {
  const { did, error } = await rotate({ probes: [400] });
  assert.match(error.message, /PROBE FAILED.*we_old.*left ENABLED/s);
  assert.ok(!did.some((d) => d.startsWith("we_")), did.join(", "));
});

test("a secret that could not be stored stops the run before the function is touched", async () => {
  const { did, error } = await rotate({ storeFails: true });
  assert.match(error.message, /aws exited/);
  assert.deepEqual(did, ["create"]);
});

test("a rotation that stopped halfway is finished by the next one", async () => {
  // Two enabled endpoints at one address: Stripe would deliver to both and one
  // would always fail. Both go.
  const half = { ...good, id: "we_half", metadata: {} };
  const { did } = await rotate({ existing: [half, good] });
  assert.deepEqual(did.slice(-2), ["we_half disabled=true", "we_old disabled=true"]);
});

test("nothing to do means one endpoint, nine events, the pin, and proof", () => {
  assert.equal(endpointIsCurrent([good]), true);
  assert.equal(endpointIsCurrent([]), false);
  assert.equal(endpointIsCurrent([good, good]), false);
  assert.equal(endpointIsCurrent([{ ...good, metadata: {} }]), false);
  assert.equal(endpointIsCurrent([{ ...good, api_version: null }]), false);
  assert.equal(endpointIsCurrent([{ ...good, enabled_events: good.enabled_events.slice(1) }]), false);
  assert.deepEqual(enabledAt([good, { ...good, status: "disabled" }, { ...good, url: "https://x" }], URL_), [good]);
});

test("the function may be given a restricted key, but only on purpose", () => {
  assert.deepEqual(pickFunctionKey({ apiKey: "sk_live_a" }), { key: "sk_live_a", separate: false });
  assert.deepEqual(pickFunctionKey({ apiKey: "rk_live_op", functionKey: "rk_live_fn" }), { key: "rk_live_fn", separate: true });
  // An operator's restricted key must not be stored just because it was there.
  assert.throws(() => pickFunctionKey({ apiKey: "rk_live_op" }), /STRIPE_FUNCTION_KEY/);
});

test("a function key of the wrong mode or kind is refused, and never echoed", () => {
  const refuse = (apiKey, functionKey, why) =>
    assert.throws(() => pickFunctionKey({ apiKey, functionKey }), (e) => why.test(e.message) && !e.message.includes(functionKey));
  refuse("sk_test_a", "sk_live_secret", /LIVE key and STRIPE_API_KEY is a test key/);
  refuse("sk_test_a", "rk_live_secret", /LIVE key/);
  refuse("sk_live_a", "rk_test_secret", /test key and STRIPE_API_KEY is a LIVE key/);
  refuse("sk_live_a", "whsec_secret", /not a Stripe secret key/);
});

test("the probe carries a signature the handler can verify", async () => {
  let seen;
  const r = await probeEndpoint({
    url: URL_,
    secret: SECRET,
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return { status: 200, text: async () => "ok" };
    },
  });
  assert.equal(r.status, 200);
  const [, t, v1] = /^t=(\d+),v1=([0-9a-f]+)$/.exec(seen.init.headers["Stripe-Signature"]);
  assert.equal(v1, createHmac("sha256", SECRET).update(`${t}.${seen.init.body}`).digest("hex"));
  assert.ok(!REQUIRED_WEBHOOK_EVENTS.includes(JSON.parse(seen.init.body).type));
});

test("a function that cannot be restarted is an error, not a silent skip", () => {
  assert.throws(
    () => recycleFunction({ fnName: "fn", region: "r", spawnSyncImpl: () => ({ status: 254, stderr: "AccessDenied" }) }),
    /could not recycle fn: AccessDenied/
  );
});
