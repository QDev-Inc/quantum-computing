# quantum-stripe

Billing for the Quantum Learner **credit wallet** — the backend that turns a
Stripe payment into wallet credits and tier entitlements. One Lambda behind an
HTTP API v2, and a second one on no API that ends a member's plan when they close
their QDEV account. For **us-east-2**, the region of the member pool.

**Status on 2026-12-26: not deployed for learn.quantumdev.io, and the store is
closed.** The Stripe account is QDEV INC, whose id is in
`scripts/stripe/lib/accounts.mjs`. It is empty, and its sandbox has not been
created. The stack, accounts and endpoints that served earlier addresses are
retired; nothing here refers to them. Start at [Runbook](#runbook).

## Layout

| File | What it holds |
| --- | --- |
| `index.mjs` | The four routes, Checkout construction, the webhook switch (which event reaches which module), and the production wiring. `createHandlerCore(deps)` is the one public entry. |
| `catalog.mjs` | What is sold, which events matter, the pinned API version. Imports nothing, so the operator scripts under `scripts/stripe/` can read it without the SDKs. |
| `wallet-store.mjs` | The three row kinds and `applyOnce`, the exactly-once transaction — the **only** place a balance is written. The repo-wide credit-writer and TTL guards pin this file. |
| `ownership.mjs` | Which Stripe objects are Learn's. The account may serve other QDEV products, and a webhook endpoint hears about all of them. |
| `subscriptions.mjs` | What a member's subscription is now, read from Stripe and never from an event. The plan comes from the price's `lookup_key`. |
| `checkout.mjs` | Opening a subscription Checkout without ever opening two. |
| `fulfillment.mjs` | Money in: Checkout Sessions, paid invoices, and the debt split every grant goes through. |
| `clawback.mjs` | Money out: `reclaim()`, the refund and dispute arithmetic. |
| `secret.mjs` | Reading the Stripe secret, and refusing a key that belongs to another stack. Both functions start here. |
| `close-member.mjs` | The second function: ends a member's plan when their account is closed. See [When a member closes their account](#when-a-member-closes-their-account). |

Every module a handler imports must be listed in `package.json`'s `files`:
`sam build` packages with `npm pack`, which ships only that allowlist, and a
module left off it is missing from the deployed bundle. `template.test.mjs`
asserts the list matches the import graph.

## Routes

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/checkout` | Cognito JWT | Create a Checkout Session for a tier subscription or a credit top-up; returns `{ url }`. Body `{ lookupKey }` or `{ amountUsd }`, with an optional `locale` of `en` or `es`. A member who already has a plan gets 409 `already_subscribed`, and the page opens the portal. |
| `POST` | `/portal` | Cognito JWT | Create a Billing Portal Session (self-serve manage/cancel); returns `{ url }`. |
| `GET` | `/wallet` | Cognito JWT | The caller's `{ tier, credits, subscriptionStatus, clawbackOwedCredits, currentPeriodEnd, cancelAtPeriodEnd, hasBillingAccount }`. `currentPeriodEnd` is unix seconds or null. |
| `POST` | `/webhook` | **public** | Stripe-signed events. The **only** writer of credits and tier. |

Identity on the authenticated routes is the verified Cognito `sub` from the API
Gateway JWT authorizer — never anything in the request body. The webhook is
excluded from that authorizer (Stripe can't present a JWT) and is authenticated
in-handler by the `Stripe-Signature` HMAC.

## When a member closes their account

Accounts are closed on quantumdev.io, by the accounts stack in `qdev-home`. Before
it deletes anything it calls the function `<NamePrefix>-close-member` in this
stack, so a closed account can never go on being charged.

| | |
| --- | --- |
| Called by | The accounts stack's function that closes an account, directly and synchronously, by function name. It is on no API and has no URL. |
| Sent | `{"sub":"<cognito sub>"}` |
| Answers | `{"ok":true,"cancelled":<number>}` or `{"ok":false,"error":"<short code>"}` |
| Throws | Only when it cannot start: no secret, or another stack's key |
| Time limit | 10 seconds. The caller must wait longer than that, and its own limit must be longer still. |

It closes the member's open Learn Checkout pages, cancels every live Learn
subscription at once, and looks again until Stripe shows nothing left. There is no
refund and no part-month bill. Another QDEV product's subscriptions are never
touched. Calling it again is safe, and answers `cancelled: 0` when there was
nothing to do. A member who never bought anything gets that answer too.

`error` is one of:

| Code | Meaning |
| --- | --- |
| `bad_request` | No usable `sub` was sent |
| `wallet_unavailable` | The wallet table could not be read |
| `stripe_unavailable` | Stripe refused, or could not be reached, on every try |
| `out_of_time` | Some may be cancelled already. The next call finishes the rest |

On any answer but `ok: true` the caller deletes nothing and tells the member to try
again or write to support@quantumdev.io.

**What is kept.** The wallet row, the purchase receipts and the grant markers stay
in the table, and the customer, invoices and payments stay in Stripe. They are the
record of what was paid, which tax law requires a business to keep, and a refund or
a dispute can still arrive for months. The wallet row holds the member id, the
Stripe customer id, the balance and the plan's status, and no name or email address.
The function writes nothing: Stripe tells the webhook about each cancellation, and
the webhook records it on the row like any other. Credits left in the wallet can no
longer be spent, because nobody can sign in as that member again. Deleting the
row, when somebody asks for that, is done by hand after the tax adviser says how
long these records must be kept.

**One gap.** A sign-in token stays valid for up to its own lifetime after the
account is deleted, so a second tab that is already open could in principle still
open a Checkout page in that time. It would take a person paying by hand for an
account they just closed. If it happens, cancel and refund it in Stripe.

## Data model

One table, `quantum-stripe-wallet`, `pk`-prefixed rows (the `lambda/qpu` idiom).
Five prefixes are in use — the first four written by this Lambda (`wallet-store.mjs`),
the last by `scripts/founding-credit/`:

- `WALLET#<sub>` — `credits` (N), `tier` (S), `stripeCustomerId` (S),
  `subscriptionStatus` (S), and `clawbackOwedCredits` (N) — the residual debt
  left when a refund/dispute clawback exceeded the balance held, paid down by
  later money-in events; both metered backends refuse every spend while it is
  nonzero. The subscription's id, period end and pending cancellation are here
  too. Never expires.
- `EVENT#<stripeEventId>` — idempotency marker with `expiresAt` (TTL, 30 days).
- `RECEIPT#<paymentIntentId>` — purchase receipt ("this PaymentIntent bought N
  credits for user Y"), the only link a refund/dispute has back to what a
  payment bought. No TTL: Stripe's dispute window outlives the 30-day EVENT#
  marker. Gifts write no receipt, by design — that is what makes gifted credits
  structurally unreachable from every clawback path.
- `GRANT#<invoice or Checkout Session id>` — "the credits for this purchase have
  been added", written in the transaction that adds them, so two events about one
  purchase credit it once. No TTL.
- `FOUNDING#<cohortId>#<hash>` / `FOUNDING#<cohortId>#COUNTER` — the founding-
  cohort gift's once-only marker per recipient and its cohort-size counter,
  written by `scripts/founding-credit/issue.mjs` in the same transaction as the
  wallet grant. Not read by this Lambda.

**TTL landmine:** the table has DynamoDB TTL **enabled on the attribute
`expiresAt`**. Only `EVENT#` rows may ever carry that attribute — put it on any
other row (a `WALLET#` row especially) and DynamoDB silently deletes the whole
row at that timestamp, wallet balance and all, with no application code involved.

**Money → credits is exactly once.** Every wallet mutation is a single
`TransactWriteItems` that conditionally records the Stripe event id
(`attribute_not_exists(pk)`) *and* applies the credit/tier change. A duplicate
delivery re-attempts the same conditional put, the transaction cancels, and the
balance is untouched. Credit counts are the server-side source of truth
(`CATALOG` in `catalog.mjs`, mirroring `web/src/lib/pricing.ts`) — never read from
the client.

Purchased balances are money the learner paid for, so the table is
`DeletionPolicy: Retain` with point-in-time recovery, like `lambda/sync`'s.

## Test

```bash
cd lambda/stripe && npm ci && npm test   # node --test: index.test.mjs (the routes, through createHandlerCore),
                                         # wallet-store / fulfillment / clawback / close-member .test.mjs (each directly),
                                         # template.test.mjs (the stack)
```

All of the suites are fully offline — Stripe and DynamoDB are stubbed and injected
into `createHandlerCore`. `sam validate --lint --region us-east-2` must also pass.

## Runbook

Everything happens in the sandbox first, start to finish, and then the same steps
run on live. The store opens last, on its own switch.

**Founder** steps are done in a browser: the Stripe Dashboard, the AWS console,
Amplify, an inbox. **Operator** steps are commands, run from the repository root
unless they say otherwise.

### Before any of this

- **Sign-in works on learn.quantumdev.io** with QDEV accounts, and Learn has its
  own app client on that member pool. Billing identifies a buyer by that sign-in.
- **For opening the store, the tutor is live and spends credits.** Checkout says
  "Credits pay for AI tutor questions", and CLAUDE.md rule 13 forbids selling what
  the deployed system cannot do. The sandbox and the live set-up can both be
  finished before that; the last step cannot.
- **For opening the store, the pricing page says what credits buy.** Today its copy
  says they buy nothing, in English and Spanish. A pull request that rewrites these must be live first:
  `heroBody`, `principleWalletBody`, `principleLineBody`, `launchPricingBody`,
  `tutorTypical`, `faqCreditsA`, `faqBuyA` and `modelNotSelectableYet` in
  `web/src/i18n/locales/en.ts` and `es.ts`. The page's note for agents changes by
  itself when the store opens (`noteWhen` in `web/src/lib/agent/pages.json`).
  `scripts/pricing/check-sales-copy.mjs` fails the
  site's build while the store is open and any of the old sentences remains.

### 1. Founder: set up Stripe

In the QDEV INC account:

1. **Create a sandbox** and give the operator its account id, which starts `acct_`.
   It is not a secret. The operator records it as `SANDBOX_ACCOUNT` in
   `scripts/stripe/lib/accounts.mjs`; until then every sandbox command refuses.
2. **Public details:** business name, statement descriptor, website
   `https://learn.quantumdev.io`, support email `support@quantumdev.io`, and the
   privacy page. Leave the terms of service address empty until terms that cover
   subscriptions exist, and leave the stack's `RequireTermsConsent` off with it.
3. **Failed payments:** when every retry has failed, **cancel the subscription**.
   Any other ending leaves a member owing money with no end date.
4. **Customer emails:** successful payments, refunds, failed payments with a link
   to update the card, and upcoming renewals.
5. **Checkout:** limit customers to one subscription. `/checkout` refuses a second
   one too, and closes all but one page when two are opened at once; this is the
   second guard.
6. **Tax:** ask a tax adviser where QDEV must register to collect sales tax or VAT
   on these plans, and whether the prices include it. Until there is a
   registration, leave `AutomaticTax` off. A subscription opened while it is off
   collects no tax until someone updates it.

Settings 2 to 5 are separate in the sandbox and on live. Set them in both.

### 2. Founder: make the keys

Two restricted keys in each of the sandbox and live, so four in all. Give each a
name that says what it is for.

| Key | Used by | Needs |
| --- | --- | --- |
| Function key | both deployed Lambdas | **write:** Checkout Sessions, Customers, Customer portal, Subscriptions. **read:** Prices, Invoices, PaymentIntents, Account |
| Operator key | the scripts below | **write:** Products, Prices, Customer portal, Webhook Endpoints. **read:** Subscriptions, Account |

These lists come from the calls the code makes and have not been tried against a
real account. If one is short, Stripe's error names the missing permission. Prove
them in the sandbox before making the live ones. The end-to-end run in step 7
also needs the sandbox's full secret key, because it makes customers, refunds and
disputes.

A key never goes in a message, a file, this repository or a command line. The
operator sets one like this. The prompt shows nothing, and shell history keeps
nothing:

```bash
read -rs STRIPE_API_KEY && export STRIPE_API_KEY
read -rs STRIPE_FUNCTION_KEY && export STRIPE_FUNCTION_KEY    # step 6 only
unset STRIPE_API_KEY STRIPE_FUNCTION_KEY                      # when done
```

`op read` from 1Password works too, for whoever has it.

### 3. Operator: products, prices and the billing portal

```bash
make stripe-catalog ACCOUNT=sandbox            # dry run: lists what it would do
make stripe-catalog ACCOUNT=sandbox APPLY=1    # writes
```

It creates the three products (`ql_credits` with that literal id, which custom
top-ups name), one price per lookup key, and one billing portal configuration. It
prints the portal configuration's id, `bpc_...`; step 5 needs it. A second run
writes nothing. A failed run is finished by running it again.

The portal lets a member cancel at the end of the period, change their card, see
invoices and change their email. Plan and quantity changes are off, because
nobody has decided how many credits a change in mid-month is worth.

### 4. Founder: create the secret in AWS

In Secrets Manager, us-east-2, in the account that will run the stack: **Store a
new secret**, **Other type of secret**, **Plaintext**, and enter this with the
**function key** in place:

```json
{ "secretKey": "<the function key>", "webhookSecret": "whsec_PLACEHOLDER" }
```

Name it `quantum-stripe-sandbox` for the sandbox or `quantum-stripe` for live. The
real webhook secret exists only after step 6, which writes it. A stack whose name
contains `sandbox` accepts only a test key, and any other stack only a live key;
with the wrong one the function refuses to start.

### 5. Operator: deploy the stack

`QL_AWS_PROFILE` names the AWS profile, for the QDEV account that will run the
stack. It is not `ql-prod`, the profile other runbooks in this repository use: that
account is retired for Learn. The shell's own `AWS_PROFILE` is never used. Check what the profile reaches before the first deploy:
`aws sts get-caller-identity --profile "$QL_AWS_PROFILE"`.

```bash
cd lambda/stripe && npm ci && npm test && sam build
sam deploy --stack-name quantum-stripe-sandbox --region us-east-2 --profile "$QL_AWS_PROFILE" \
  --capabilities CAPABILITY_IAM --resolve-s3 \
  --parameter-overrides \
    NamePrefix=quantum-stripe-sandbox \
    MetricNamespace=QuantumStripeSandbox \
    StripeSecretName=quantum-stripe-sandbox \
    UserPoolId=<member pool id> \
    UserPoolClientId=<Learn's app client id on that pool> \
    PortalConfigurationId=<bpc_... from step 3> \
    SiteOrigin=https://learn.quantumdev.io \
    WalletDeletionProtection=false
```

For live, use `quantum-stripe` for the stack name and the secret, leave out
`NamePrefix` and `MetricNamespace` (their defaults are the live names), and give
the production pool, its client and the live portal id.

- **`UserPoolId` and `UserPoolClientId` have no default.** With the wrong pool the
  stack deploys cleanly and then refuses every member.
- **`SiteOrigin` must be the address members use**, and must be passed on every
  deploy. It is the CORS origin and where Checkout sends people back. SAM writes it
  into the API definition when it builds, so changing the parameter alone does
  nothing. Getting this wrong broke the store on 2026-08-31.
- **`WalletDeletionProtection=false` is for the first deploy only.** Deploy again
  with `true` as soon as the first one succeeds, before anyone can buy.
- If AWS refuses the function's reserved concurrency, pass `MaxConcurrency=0`.
- **Never change `NamePrefix` on a stack that has members.** It makes a new, empty
  wallet table.

**Founder, the same day:** open the confirmation email from AWS Notifications at
the `AlertEmail` address (default `info@quantumdev.io`) and confirm it. No alarm
arrives until then, and AWS deletes an unconfirmed subscription after 48 hours
without saying so.

### 6. Operator: the webhook

Take the `WebhookUrl` output from step 5. `--aws-account` is the AWS account's name
as its organization lists it; the script checks that the profile really reaches
that account. Where the organization cannot be read, export
`QL_EXPECT_ACCOUNT=<12-digit id>` instead. That number never goes in this
repository.

```bash
# Sandbox. It also repeats step 3, which by now changes nothing.
node scripts/stripe/provision-sandbox.mjs --expect-account sandbox \
  --webhook-url <WebhookUrl> \
  --secret-id quantum-stripe-sandbox --function quantum-stripe-sandbox \
  --aws-account "<AWS account name>"

# Live, and any later rotation in either.
node scripts/stripe/rotate-webhook-endpoint.mjs --expect-account live \
  --url <WebhookUrl> \
  --secret-id quantum-stripe --function quantum-stripe \
  --aws-account "<AWS account name>" --confirm-live
```

Both need `STRIPE_FUNCTION_KEY` set to the key from step 4, because the secret is
stored as one value and this rewrites it. They create the endpoint with all nine
events and a pinned API version, store the signing secret, restart the function,
and send it a signed test delivery. Only when the function accepts that is an
older endpoint at the same address switched off. If the script stops partway, run
it again.

> **Never type, paste, echo or `--arg` a `whsec_`.** The signing secret is the
> credit-minting key of this system: `/webhook` is the only route with
> `Authorizer: NONE`, the HMAC is its entire authentication, and the handler
> then trusts `client_reference_id` and `metadata.credits` verbatim. Anyone
> holding it can grant themselves arbitrary credits in any learner's wallet.
> The script exists so it lives only inside one process and the `aws` child it
> is piped to — never in argv, shell history, the process table, or a
> transcript.

> **A warm container keeps the OLD secret.** Rotating the Secrets Manager value
> alone changes nothing for a running function — it goes on verifying against
> the previous secret and rejecting every delivery with a 400 (rehearsed in the
> sandbox: 24 invocations, wallet untouched). The forced
> `update-function-configuration` and the signed probe are the reason this is a
> script rather than a runbook paragraph; do not substitute "the next cold
> invocation will pick it up."

The nine events themselves come from `REQUIRED_WEBHOOK_EVENTS` — the script
imports them, so there is no list to retype. To read them:

```bash
node -e "import('./lambda/stripe/catalog.mjs').then(m=>console.log(m.REQUIRED_WEBHOOK_EVENTS.join('\n')))"
```

Creating the endpoint through the API rather than the Dashboard is not a
preference: the Dashboard can only pin *your account version* or *latest*, and
`api_version` is creation-only, so a Dashboard endpoint's payload shape moves
under the deployed handler. That is exactly how `invoice.subscription` moved to
`parent.subscription_details` and broke every subscription grant.

> **This list was wrong here for months, and production inherited the mistake.**
> It named six events and omitted `charge.refunded`,
> `charge.dispute.funds_withdrawn` and `charge.dispute.funds_reinstated`. On
> 2026-08-17 the live endpoint was found subscribed to four of the nine, so the
> entire clawback path — fully implemented and fully tested — could never fire:
> a refund would have returned the customer's money and left the credits spent.
> `index.test.mjs` R9 could not catch it because it compares the code's list to
> the code's `switch`, never to the Dashboard. `scripts/stripe/check-webhook-parity.mjs`
> is the check that closes that loop; run it after any endpoint change.

Two groups are load-bearing and easy to skip:

- **the async pair** — delayed-notification methods (Klarna, Cash App, Amazon
  Pay, ACH) complete the session with `payment_status: "unpaid"`, and the
  handler fulfills nothing until `async_payment_succeeded` lands;
- **the three clawback events** — without them money can leave and credits stay.

Deliberately NOT subscribed: `charge.dispute.created`, which also fires for
inquiries where Stripe withdraws nothing; clawing back there would zero a
paying customer's wallet for free.

### 7. Operator: prove it

```bash
make stripe-parity ACCOUNT=sandbox ENDPOINT=<WebhookUrl>     # read-only

# Sandbox only, with the sandbox's full secret key in STRIPE_API_KEY:
node scripts/stripe/e2e-sandbox.mjs --expect-account sandbox \
  --aws-account "<AWS account name>" \
  --table quantum-stripe-sandbox-wallet --sub e2e-$(date +%s)
```

The second one buys, renews, declines a renewal, cancels both ways, changes a
plan, refunds, disputes and repeats a delivery, and reads the wallet after each.
Every step must pass. If the account has more than one webhook endpoint, name ours
with `--webhook-endpoint we_...`.

Then once by hand in a browser, against the sandbox: sign in, subscribe with the
test card 4242 4242 4242 4242, see the credits arrive, open Manage billing, cancel,
and see the date the plan ends. Do it in English and in Spanish. The stack accepts
the site at `http://localhost:3000`, so run it there with the sandbox's
`BillingUrl` output as `NEXT_PUBLIC_BILLING_URL`, `NEXT_PUBLIC_SALES_OPEN=1` and
the staging pool's sign-in settings. Checkout returns to `SiteOrigin`, not to
localhost, so open `http://localhost:3000/workspace` yourself after paying.

Then as a new member, with a card that is declined (4000 0000 0000 0002): go back to
the pricing page and choose the same plan, which must return to the page that can
still be paid. Decline again, go back and choose the other plan, which must open a
new page. Pay it, and check in Stripe that the member has one subscription and that
the first one was cancelled. This was built from Stripe's documentation and has not
been seen happen yet.

Then the function that ends a plan when an account is closed. Give it a sandbox
member who has a plan, twice. The first answer must be `"cancelled":1` and the
second `"cancelled":0`, and Stripe must show the subscription cancelled at once:

```bash
aws lambda invoke --profile "$QL_AWS_PROFILE" --region us-east-2 \
  --function-name quantum-stripe-sandbox-close-member \
  --cli-binary-format raw-in-base64-out --payload '{"sub":"<the member id>"}' /dev/stdout
```

It has been tested against stand-ins only, and has not met Stripe yet.

### 8. The same on live

Repeat steps 3 to 7 with the live keys, without the end-to-end script, which
refuses a live key.

```bash
make stripe-catalog ACCOUNT=live                   # dry run; the founder reads it
make stripe-catalog ACCOUNT=live CONFIRM_LIVE=1    # after the founder says yes
make stripe-parity ACCOUNT=live ENDPOINT=<WebhookUrl>
```

### 8a. Operator: join it to closing an account

Do this on staging with the sandbox stack, then on production with the live one, and
**before the store opens**. The outputs `CloseMemberFunctionName` and
`CloseMemberFunctionArn` go to the accounts stack in `qdev-home`, which calls the
function by name and needs `lambda:InvokeFunction` on that one ARN. Its own runbook
says where. Until the name is set there, closing an account works as before and
leaves a plan running.

Then close a test member's account that has a plan, on quantumdev.io, and check in
Stripe that the plan ended.

### 9. Founder: open the store

In Amplify's environment variables, add `NEXT_PUBLIC_BILLING_URL` (the live
`BillingUrl` output) and redeploy. Members then have a wallet and a Manage billing
button, and nothing is for sale. When "Before any of this" is all true, the new
pricing copy included, add `NEXT_PUBLIC_SALES_OPEN` with the value `1` and redeploy.
If that build fails on `check-sales-copy`, the old copy is still there and the site
stays as it was. Buy the smaller plan with
a real card, check that the credits arrive, then cancel and refund it in Stripe.

### Rollback

| Problem | Do this | What keeps working |
| --- | --- | --- |
| Stop selling | **Founder:** remove `NEXT_PUBLIC_SALES_OPEN` in Amplify and redeploy | Wallets, renewals, Manage billing, cancelling |
| Stop selling now, for a page already open too | **Founder:** as above, and archive both plan prices in Stripe | The same. Archived prices go on renewing for the members who have them |
| A bad deploy of the function | **Operator:** check out the last good commit and run step 5 again with the same parameters | On live, Stripe retries failed deliveries for about three days |

- A Checkout page that is already open can still be paid until it closes. Those
  buyers get their credits as normal.
- Archiving stops new subscriptions within about ten minutes, the time the function
  remembers a price. `make stripe-catalog` opens archived prices again.
- **Leave `NEXT_PUBLIC_BILLING_URL` set.** Without it members lose the button that
  cancels their plan.
- **While anyone has a plan, never** delete the stack, switch off the webhook, or
  change `NamePrefix`. Stripe would go on charging people and no credits would
  arrive.
- Practise the first row once before the store opens.

## Where the evidence lives

Three log groups, and the difference matters when the storefront is down:

- `/aws/lambda/<prefix>` — everything the handler itself logs. Every
  `console.error` in the handler's modules is pinned to a metric filter and an alarm
  (`template.test.mjs` asserts that in both directions), because the money
  paths return 200 and so trip neither the Lambda `Errors` alarm nor the 5xx one.
- `/aws/lambda/<prefix>-close-member` — one line for each account that could not
  be closed, with a short code, the member id and Stripe's error code. The
  `<prefix>-member-not-closed` alarm watches for it, and
  `<prefix>-close-member-errors` for a function that could not start.
- `/aws/apigateway/<prefix>` — the gateway's access log. A JWT the Cognito
  authorizer refuses is answered **before any invocation**, so it leaves
  nothing at all in the function's group. `$.authorizerError` on those lines is
  what names the reason (audience, issuer, expiry); the `<prefix>-auth-rejected`
  alarm fires on a sustained run of 401s rather than a single one, because a
  lone expired token is a learner with a tab left open.

## Sandbox vs live

They are different Stripe accounts with different ids, so they get two stacks, two
secrets and two webhook endpoints. The lookup keys are the same in both, so the
same code works against either. The two stacks can share one AWS account, where
their names differ by one word, or have one each. The scripts refuse a sandbox
name in a live run and the reverse.

## Catalog coupling

`CATALOG` in `catalog.mjs`, the tier prices/credits in `web/src/lib/pricing.ts`,
and the Stripe products/prices must agree. If you change a credit grant, change
it in all three, then run `make stripe-catalog`. A changed plan price is a new price
in Stripe that takes the lookup key from the old one. The webhook finds a member's
plan by that key, so the script refuses while anyone is subscribed on the old
price. The offline test that guards the first two is
`web/__tests__/infra/tier-catalog-parity.test.ts`, which reads BOTH files and
compares them (it also pins `CUSTOM_TOPUP_MIN_USD`/`MAX_USD` against the
published bounds); the local `CATALOG credit counts mirror the published
pricing` test pins literals only, so it cannot see a one-sided edit. The Stripe
credit count for a top-up is set from `CATALOG` at checkout, and a plan's is read
from it when the invoice is paid, so both follow automatically.
