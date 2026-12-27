/**
 * Offline tests for the PRODUCTION wiring of index.mjs — the part index.test.mjs
 * structurally cannot reach.
 *
 * `handler` is only built when `awslambda.streamifyResponse` exists, which is
 * never true under a plain `node --test`, so three things had no test at all:
 * the `HttpResponseStream.from(..., { statusCode, headers })` contract the
 * browser's byte-stream reader depends on, the fact that the wrapper actually
 * invokes the core, and the `process.env.SECRET_ID` read — a two-sided contract
 * with template.yaml whose breakage makes every model call fail and hands 100%
 * of learners the error sentinel.
 *
 * This file installs a fake `awslambda` global and dynamically imports the
 * module, so the real wiring runs with no Lambda runtime, no AWS creds and no
 * packaged corpus. `node --test` runs each file in its own process, so the fake
 * global cannot leak into index.test.mjs.
 *
 * Run: `cd lambda/tutor && npm ci && npm test`
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const recorded = [];

// index.mjs capability-checks for `streamifyResponse` rather than for the
// `awslambda` global, because an AWS SDK client used to install that global as
// an empty object and clobber a fake installed here. No current dependency does,
// but the check stays: the failure it prevents is silent.
globalThis.awslambda = {
  streamifyResponse: (fn) => fn,
  HttpResponseStream: {
    from: (responseStream, init) => {
      recorded.push(init);
      return responseStream;
    },
  },
};

const { handler } = await import("./index.mjs");
const { TUTOR_ERROR_SENTINEL } = await import("./tutor-core.mjs");

test("the streaming handler is constructed when the runtime provides awslambda", () => {
  assert.equal(typeof handler, "function", "handler must exist inside the Lambda runtime");
});

test("it commits 200 with text/plain — the contract the client's byte reader depends on", async () => {
  const chunks = [];
  const sink = { write: (s) => chunks.push(s), end: () => {} };

  // Nothing is configured here, so the request is refused as unavailable. Getting
  // that far is itself the proof that the credential is deferred: a client built
  // at load time would have needed AWS.
  await handler({ body: JSON.stringify({ slug: "00-prereqs", question: "hi" }) }, sink);

  assert.equal(recorded.length, 1, "HttpResponseStream.from must be called once per invocation");
  const init = recorded[0];
  assert.equal(init.statusCode, 200, "the response is committed as 200 before the model call");
  assert.equal(
    init.headers["Content-Type"],
    "text/plain; charset=utf-8",
    "the client reads raw bytes, not JSON or SSE"
  );
  assert.equal(init.headers["Cache-Control"], "no-store", "an answer belongs to one member");
  // The wrapper must actually RUN the core, not merely build it, and an unset
  // pool, table and factor must refuse rather than answer for free.
  const reply = chunks.join("");
  assert.ok(reply.startsWith(TUTOR_ERROR_SENTINEL));
  assert.equal(JSON.parse(reply.slice(TUTOR_ERROR_SENTINEL.length)).code, "unavailable");
});

test("the verifier checks an ID token for the configured pool and client", async () => {
  const { buildVerifier } = await import("./index.mjs");
  assert.equal(buildVerifier({ userPoolId: "", clientId: "x" }), undefined);
  assert.equal(buildVerifier({ userPoolId: "us-east-2_AbCdEfGhI", clientId: "" }), undefined);

  // A real RS256 key pair, made here, stands in for the pool's published keys, so
  // the library's own checks run and nothing leaves the machine.
  const { generateKeyPairSync, createSign } = await import("node:crypto");
  const pool = "us-east-2_AbCdEfGhI";
  const client = "1example23456789012345678";
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const verifier = buildVerifier({ userPoolId: pool, clientId: client });
  verifier.cacheJwks({ keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }] });

  const encode = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const token = (claims = {}, key = pair.privateKey) => {
    const now = Math.floor(Date.now() / 1000);
    const body = `${encode({ alg: "RS256", kid: "k1" })}.${encode({
      sub: "ada",
      iss: `https://cognito-idp.us-east-2.amazonaws.com/${pool}`,
      aud: client,
      token_use: "id",
      iat: now,
      exp: now + 600,
      ...claims,
    })}`;
    return `${body}.${createSign("RSA-SHA256").update(body).sign(key).toString("base64url")}`;
  };

  assert.equal((await verifier.verify(token())).sub, "ada");
  const past = Math.floor(Date.now() / 1000) - 10;
  for (const [why, bad] of [
    ["expired", token({ exp: past })],
    ["another app's client", token({ aud: "9other98765432109876543210" })],
    ["another pool", token({ iss: "https://cognito-idp.us-east-2.amazonaws.com/us-east-2_ZzZzZzZzZ" })],
    ["an access token", token({ token_use: "access" })],
    ["signed by someone else", token({}, other.privateKey)],
    ["not a token", "ada"],
  ]) {
    await assert.rejects(verifier.verify(bad), undefined, why);
  }
});

test("every env var the handler reads is declared in template.yaml", () => {
  // The same code-to-template pinning idiom template.test.mjs uses for the metric
  // filter's log term, applied to the variable that makes the function work at
  // all: rename either side and the model id is undefined, every model call
  // fails, and nothing outside CloudWatch says why.
  const source = readFileSync(new URL("./index.mjs", import.meta.url), "utf8");
  const template = readFileSync(new URL("./template.yaml", import.meta.url), "utf8");

  // Environment reads belong in index.mjs alone, or this check misses them.
  for (const file of ["tutor-handler.mjs", "tutor-store.mjs", "tutor-billing.mjs", "tutor-core.mjs"]) {
    assert.doesNotMatch(readFileSync(new URL(`./${file}`, import.meta.url), "utf8"), /process\.env/, file);
  }
  const read = [...source.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((m) => m[1]);
  assert.ok(read.includes("SECRET_ID"), "the handler must still read SECRET_ID");
  assert.ok(
    !read.includes("TUTOR_MODEL_ID"),
    "TUTOR_MODEL_ID is a Bedrock-era leftover — model ids come from MODEL_IDS now"
  );

  const declared = template.slice(template.indexOf("Environment:"));
  for (const name of new Set(read)) {
    assert.match(
      declared,
      new RegExp(`^\\s+${name}:`, "m"),
      `${name} is read by index.mjs but not declared under Environment: Variables:`
    );
  }
});
