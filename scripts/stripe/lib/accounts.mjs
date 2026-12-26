/**
 * The Stripe accounts this repo may talk to, in one place.
 *
 * The owner's Stripe login also controls other businesses, so every script here
 * asserts identity and never infers it. That guard is only as good as the
 * account id an operator is told to pass, and written-down ids have gone stale
 * here before: three documents kept naming a sandbox that was never provisioned.
 * So the ids live in this file, every usage block names the ALIAS, and
 * `accounts.test.mjs` fails if a retired id reappears in anything an operator
 * still follows.
 *
 * These are account identifiers, not secrets. A key is still required to do
 * anything with one, and keys are never recorded here or anywhere in this repo.
 */

/** Live: the Stripe account named "QDEV INC". */
export const LIVE_ACCOUNT = "acct_1UhI4x68J6MMvcsd";

/**
 * The sandbox under QDEV INC. NOT CREATED YET.
 *
 * This is the one place to record it. Until then the alias `sandbox` and every
 * script that writes to a sandbox refuse to run. To fill it in: in the Stripe
 * Dashboard, open QDEV INC, create a sandbox from the account picker, copy the
 * sandbox's own account id (it starts acct_ and differs from the live one), and
 * put it here in quotes.
 */
export const SANDBOX_ACCOUNT = null;

/**
 * Accounts Learn no longer bills through: the earlier live account, its sandbox,
 * and an older sandbox id that was recorded but never provisioned. Kept so the
 * guard has something to refuse, and so a reader who meets one in a dated
 * document can tell what it is.
 */
export const RETIRED_ACCOUNTS = [
  "acct_1TuFow07hJdXv6GV",
  "acct_1U5IQr0txWLZHlL3",
  "acct_1TuFpH0a2DloOdGu",
];

const RECORDED = { live: LIVE_ACCOUNT, sandbox: SANDBOX_ACCOUNT };

const SANDBOX_UNRECORDED =
  "The QDEV INC sandbox account id is not recorded yet, so nothing can be checked against it. " +
  "Create the sandbox in the Stripe Dashboard and put its acct_ id in SANDBOX_ACCOUNT, " +
  "in scripts/stripe/lib/accounts.mjs.";

/**
 * Resolve `--expect-account`. An alias (`live` / `sandbox`) becomes the id
 * recorded above, and an alias with nothing recorded throws. Anything else is
 * returned verbatim, so an explicit `acct_...` works for a read-only check and a
 * typo still fails closed at the identity check. A retired id is refused before
 * it reaches Stripe: it can only be a copy-paste from an old document.
 *
 * `accounts` exists for the tests, which must cover both the day the sandbox is
 * recorded and every day before it.
 */
export function resolveAccount(value, accounts = RECORDED) {
  if (!value) return undefined;
  if (Object.hasOwn(accounts, value)) {
    if (!accounts[value]) throw new Error(SANDBOX_UNRECORDED);
    return accounts[value];
  }
  if (RETIRED_ACCOUNTS.includes(value)) {
    throw new Error(
      `${value} is a retired Stripe account. Learn bills through QDEV INC now: ` +
        `pass --expect-account live, or sandbox.`
    );
  }
  return value;
}

/**
 * May this run write, and to which half of Stripe? Throws unless the key and the
 * account agree, and returns `{ mode, write }`.
 *
 * The rules, for every script that changes something in Stripe:
 *   - a live key goes with the recorded live account and nothing else;
 *   - a test key goes with the recorded sandbox and nothing else. A standard
 *     account answers with the SAME acct_ for its test and live keys, so naming
 *     the live account beside a test key is refused as the slip it is;
 *   - live writes need --confirm-live. --apply alone never writes to live;
 *   - with neither flag the run is a dry run.
 *
 * The identity of the key itself is proved separately, by assertAccount.
 */
export function writeTarget({ key, expectAccount, apply = false, confirmLive = false }, accounts = RECORDED) {
  const mode = /^(?:sk|rk)_(live|test)_/.exec(key ?? "")?.[1];
  if (!mode) throw new Error("STRIPE_API_KEY is not a Stripe secret key (sk_ or rk_, live or test).");

  if (mode === "live") {
    if (expectAccount !== accounts.live) {
      throw new Error(`REFUSING: that is a LIVE key, and ${expectAccount} is not the recorded live account.`);
    }
    if (apply && !confirmLive) {
      throw new Error("REFUSING: that is a LIVE key. Writing to live needs --confirm-live, not --apply.");
    }
    return { mode: "live", write: confirmLive };
  }

  if (confirmLive) throw new Error("REFUSING: --confirm-live was passed with a test key. Use --apply for the sandbox.");
  if (expectAccount === accounts.live) {
    throw new Error("REFUSING: that is a test key, but --expect-account names the LIVE account. Use --expect-account sandbox.");
  }
  if (!accounts.sandbox) throw new Error(SANDBOX_UNRECORDED);
  if (expectAccount !== accounts.sandbox) {
    throw new Error(`REFUSING: ${expectAccount} is not the recorded sandbox.`);
  }
  return { mode: "sandbox", write: apply };
}
