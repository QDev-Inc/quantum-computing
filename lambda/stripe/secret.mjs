// Reading the Stripe secret, and refusing a key that belongs to another stack.
// index.mjs (the API and the webhook) and close-member.mjs (ending a plan when
// an account is closed) both start here, so the refusal cannot differ between
// them.

import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";

export async function loadSecret(secretId, clientConfig = {}) {
  const sm = new SecretsManagerClient(clientConfig);
  const res = await sm.send(new GetSecretValueCommand({ SecretId: secretId }));
  return JSON.parse(res.SecretString);
}

/**
 * Refuse a Stripe key that does not belong in this stack, in either direction.
 *
 * A live key in a sandbox stack would write real purchases into the sandbox
 * table. A test key anywhere else is as bad: the stack would accept test events
 * as its own, and a test card number would buy real credits. A stack is a
 * sandbox only when its name says so; every other name, including none, must hold
 * a live key. Secret (sk_) and restricted (rk_) keys are both accepted.
 *
 * The deployed function holds its key for the life of the container, so this is
 * thrown from the lazy build and the function never serves a request with the
 * wrong one. lazyCore un-memoizes the failure, so a corrected secret recovers on
 * the next invocation without a redeploy.
 *
 * Returns true for live, false for test.
 */
export function assertKeyMatchesStack(secretKey, stackPrefix) {
  const mode = /^(?:sk|rk)_(live|test)_/.exec(secretKey ?? "")?.[1];
  if (!mode) {
    throw new Error("refusing to start: the secret's secretKey is not a Stripe secret or restricted key");
  }
  const sandbox = /sandbox/.test(stackPrefix ?? "");
  if (mode === "live" && sandbox) {
    throw new Error(
      `refusing to start: a LIVE Stripe key in stack "${stackPrefix}" — a sandbox stack must never hold one`
    );
  }
  if (mode === "test" && !sandbox) {
    throw new Error(
      `refusing to start: a TEST Stripe key in stack "${stackPrefix}" — only a stack with "sandbox" in its name may hold one`
    );
  }
  return mode === "live";
}
