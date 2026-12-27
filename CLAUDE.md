# Quantum Computing Workspace (Amazon Braket)

## About This Project

This is a quantum computing learning and experimentation workspace using Amazon Braket.
It follows a progressive learning path from linear algebra (00-linear-algebra) and circuit
fundamentals (01-foundations) through
production hybrid quantum-classical workloads (06-hybrid-jobs), with focused tracks on
Quantum Machine Learning and Quantum Chemistry.

## Email addresses and domains

**Changed 2026-12-06. `quantumdev.io` is the only domain.** `quantumlearner.dev`
is no longer registered to this project (founder, 2026-12-06), so every address
on it is dead: `hq@`, `christian.perez@`, and the four AWS root addresses
`aws-prod@`, `aws-dev@`, `braket@` and `hq@quantumlearner.dev`. Nothing may
default to, notify, or name an address on that domain or on an Altivum domain.

| Address | Use |
|---|---|
| `info@quantumdev.io` | QDEV's address for privacy questions and for alarms, as in `qdev-home`. It is the `AlertEmail` default of every template here and the contact on the privacy page. |
| `support@quantumdev.io` | QDEV's reply-to for mail sent to members. |

Do not invent an address. If work needs one that is not in this table, ask the
founder to create it first.

- **The four Delta Centric member accounts still carry root emails on the dead
  domain** (QL-Prod, QL-Dev, Braket Workloads, Quantum Learner - HQ). Mail to
  them goes nowhere, so a root password reset by email is impossible. The
  organization's management account can change a member account's root email
  from the AWS Organizations console; that, or closing an account that is no
  longer needed, is owed for each of the four.
- **An SNS email subscription delivers NOTHING until it is confirmed** from the
  inbox, once, per topic. Changing `AlertEmail` and redeploying replaces the
  subscription, which means the new address starts unconfirmed and the alarms go
  silent until someone clicks the link. Check with
  `aws sns list-subscriptions-by-topic` after any such change; a
  `PendingConfirmation` subscription ARN is the symptom for the first 48 hours.
  **After 48 hours SNS deletes the unconfirmed subscription**, and the symptom
  becomes an EMPTY list while every alarm still reads OK/ALARM normally; a
  later stack update does NOT recreate it. Re-subscribe with `aws sns subscribe`
  and confirm the same day.
- **Any stack still deployed from before the move notifies a dead address**
  (the earlier defaults were `hq@quantumlearner.dev` and an Altivum address).
  Its alarms are silent until it is redeployed or its topic is re-subscribed.
- This repo is PUBLIC. Do not add a personal address that is not already
  published.

## AWS — this project runs under Delta Centric, not Altivum

**Changed 2026-12-26: the site and its billing run in the QDEV accounts.** Learn's
Amplify app has been in the QDEV production account, us-east-2, since 2026-12-07.
The member pool learners sign in with is there too. The billing stack goes to the
same account and region, and its sandbox twin to the QDEV staging account. Neither
billing stack is deployed yet. `lambda/stripe/README.md` is the billing runbook.

What this section says about QL-Prod running the platform (Amplify, Cognito, the
Lambdas, the credit wallet) describes the **retired** arrangement: that pool, that
wallet table and those endpoints serve no learner of learn.quantumdev.io. What is
still deployed there has not been re-checked. The Braket Workloads account and its
spend fences are unchanged.

**Changed 2026-08-27.** Quantum Learner belongs to the **Delta Centric** AWS
organization. Anything describing this project as an Altivum workload is history.

**Account numbers never appear in this repo** — it is public, and
`docs/account-migration-runbook.md` already sets the convention: resolve ids from the
org by account *name* at run time, and reference them as shell variables. Keep the
numbers in deployed configuration and the founder's private notes. Structure by name:

```
Delta Centric Org (management)
└── Ventures
    └── Quantum Learner OU
        ├── QL-Prod               aws-prod@quantumlearner.dev   (created 2026-08-27)
        ├── QL-Dev                aws-dev@quantumlearner.dev    (created 2026-08-27)
        ├── Braket Workloads      braket@quantumlearner.dev     (created 2026-08-27)
        └── Quantum Learner - HQ  hq@quantumlearner.dev         (created 2026-08-25)
```

The root emails in that tree are on `quantumlearner.dev`, which is gone (see
"Email addresses and domains" above). They are shown as recorded, not as
working addresses.

**The intended split** (founder, 2026-08-27):

- **`QL-Prod` runs all production EXCEPT Braket jobs** — Amplify, Cognito, the six
  Lambdas, the credit wallet. This is the platform migration's destination.
- **`Braket Workloads` runs the QPU jobs and nothing else.** Isolating hardware
  execution puts real-money spend and its blast radius in one account with its own
  Budgets fence, separate from auth, billing and the web app.
- **`QL-Dev`** is the non-production twin.
- **`Quantum Learner - HQ`** is the **shared-services / org-level home**: the
  `quantumlearner.dev` Route 53 zone, ACM certificates, shared artifact and log
  buckets, CI/OIDC deploy roles, and consolidated Budgets. Prod, Dev and Braket
  consume from it; it runs no application workload of its own.
  **The domain lives here as of 2026-08-28** — both the Route 53 registration and
  the NS delegation moved from the personal account. Its zone is live
  infrastructure: the MX carries the root email of four AWS accounts (`hq@`,
  `braket@`, `aws-prod@`, `aws-dev@`), which is also how those accounts recover.
  Before touching any domain, check what its MX serves — replicate records into
  the destination and verify with `dig @<dest-ns>` BEFORE moving delegation.

Name the account, never "Quantum Learner" — four accounts in this OU answer to that.

- **Domain (updated 2026-12-06): the canonical address is `learn.quantumdev.io`.**
  Quantum Learner is the Learn product of QDEV (quantumdev.io, repo
  `QDev-Inc/qdev-home`). **Live since 2026-12-07** from a new Amplify app in the
  QDEV account (the one that serves quantumdev.io), building `main` with `web` as
  the monorepo root and no environment variables, so it runs with no backend.
  Amplify accepted `learn` as a subdomain of `quantumdev.io` beside the root
  site's own association and wrote the DNS itself. Sign-in, sync, tutor, review
  emails and billing are NOT wired; `docs/learn-quantumdev-io-cutover.md` lists
  them in order. qdev-home's PRODUCT.md records
  every `.dev` domain as retired on 2026-10-31, and the founder confirmed on
  2026-12-06 that `quantumlearner.dev` is gone. The "vanity domains are
  PERMANENT" paragraph below is therefore history: no redirect from an earlier
  address exists, and the mail those domains carried is dead. Founder decisions
  of 2026-12-06:
  - **The site is drawn in the Quantum Design System**, fully monochrome. See
    "Design system" below and `web/DESIGN.md`.
  - **Accounts start from a clean slate.** Learners sign in with their QDEV
    account (the member pool in `qdev-home`'s `infra/accounts.yaml`). No account
    from an earlier user pool carries over, so nothing is migrated: not users,
    progress, wallets or badges. `infra/workspace/cognito.yaml` and every note
    in this file about the QL-Prod pool describe the retired arrangement.
  - **Billing moved to a different Stripe account**, QDEV INC, recorded
    2026-12-26 under "Stripe account" below and in
    `scripts/stripe/lib/accounts.mjs`. Its sandbox does not exist yet, so the
    `sandbox` alias refuses to act, which is correct. The monetization RULES
    below are unchanged.
  - The site needs no backend to run: with no `NEXT_PUBLIC_*` setting it is the
    whole curriculum with progress kept in the browser. The cutover document
    lists which setting switches on which backend.
- **Deployed reality as of 2026-08-31: the platform RUNS on QL-Prod and its
  canonical domain is `learner.quantumenv.dev`** (the Quantum Env platform
  subdomain — see the quantum-env repo's `docs/platform-subdomain-migration.md`).
  `quantumlearner.dev` + www 301 to it, `quantum.altivum.ai` still 301s onward,
  and signups land in the QL-Prod pool.
  **The vanity domains are PERMANENT infrastructure, not a bridge to be torn
  down once the 301s settle** (decided across all three product sessions,
  2026-08-31). Two independent reasons, either sufficient: the
  quantumlearner.dev zone carries the root email/MX for four AWS accounts, and
  the redirect itself is load-bearing forever because every link, bookmark and
  citation minted before the flip points at it. Retiring the domain or the
  redirect is not a cleanup task at any future date. (The
  `quantumlearner-dev-redirect` CloudFront STACK is a separate, genuinely
  orphaned thing and may be torn down — do not confuse the two.)
  Google federated sign-in runs on a Delta Centric-owned
  OAuth client (secret in the Delta Centric 1Password vault) — the Altivum
  "Logic" Google project is out of the auth path. The Altivum copies (six Lambdas,
  the old pool, the old Amplify app, both old Stripe endpoints) are still
  DEPLOYED but no longer resolvable by learners — teardown is a separate plan.
  Outstanding: Task 12 Steps 1/5/6 and Task 13; see `scripts/migration/README.md`
  (the operator log) for exactly what happened and what is owed. The
  Braket half executed 2026-08-28: `quantum-qpu-submit`'s two Braket API calls
  (`CreateQuantumTask` in submit, `GetQuantumTask` in the reconciler) now run
  cross-account under an assumed role in **Braket Workloads**, everything else the
  same two Lambdas do (the ledger, the wallet debit, the entitlement gate) still
  runs in Altivum. Three stacks are live: `quantum-braket-workloads` (eu-north-1 —
  execution role + results bucket), `quantum-braket-spend` (us-east-2 — budget +
  spend topic), and `quantum-hq-foundations` (us-east-1, in **Quantum Learner -
  HQ** — the quantumlearner.dev zone, authoritative since 2026-08-28, plus the
  OU budget). Reach either account with a chained CLI
  profile — `ql-braket`, `ql-hq`, or `ql-prod` — each assuming
  `OrganizationAccountAccessRole` from `org-admin`. Do not assume any other
  resource is in Delta Centric because this section exists.

**Use the `org-admin` profile for any Delta Centric work — never `personal-dev`.**

| Profile | Account | Reaches other Delta Centric accounts |
|---|---|---|
| `org-admin` | Delta Centric Org (management) | **Yes**, via `OrganizationAccountAccessRole` |
| `personal-dev` | Christian Perez - Personal | **No** — AccessDenied |
| *(ambient, no `--profile`)* | Whatever the shell's `AWS_PROFILE` names (interactive shells are moving to `personal-dev`), else Altivum's `[default]` | **No**, and neither is a Quantum Learner account |

`personal-dev` is a **delegated administrator for the Organizations service**, so it can
`ListAccounts` and `DescribeOrganization` and therefore *looks* org-wide. It is not:
service delegation grants org reads, not `sts:AssumeRole` into sibling accounts. Prove
access with an actual `assume-role`, never from a successful `ListAccounts` — the same
"a profile name is not evidence" rule the Stripe section states below.

**The ambient profile is never a Quantum Learner account.** It is whatever the shell's
`AWS_PROFILE` names (interactive shells on this machine are moving to `personal-dev`), or
Altivum's `[default]` where that is unset. Either way an AWS command that omits
`--profile` runs outside this project's accounts, silently. The live runbooks
(`lambda/*/README.md`, `infra/*/README.md`) target QL-Prod unless a command names another
profile (`lambda/stripe/README.md` does: billing goes to the QDEV accounts, never `ql-prod`); pass `--profile ql-prod` (or `ql-braket` / `ql-hq`) on every call, read-only ones
included. `docs/billing-cutover-runbook.md` and `docs/account-migration-runbook.md` are dated
Altivum-era records: do not run their commands as written. The repo's own write and deploy
scripts take their profile from `QL_AWS_PROFILE`, never `AWS_PROFILE`, and prove the account
before acting (`scripts/lib/aws-target.sh`, `scripts/lib/aws-target.mjs`). The Stripe scripts
have no built-in account: `--aws-account "<name>"` names it and the organization must agree
(through `QL_ORG_PROFILE`), or `QL_EXPECT_ACCOUNT` gives the id where the organization cannot
be read. The tutor's scripts work the same way. The QPU ones still name QL-Prod. The curriculum's own-account `make deploy-infra` /
`make teardown-infra` / `build_and_push.sh` still require `QL_AWS_PROFILE`, assert
`QL_EXPECT_ACCOUNT` when it is set, and otherwise print the account reached as unverified.

**Deploying `infra/workspace/cognito.yaml` (stack `quantum-workspace-auth`, QL-Prod
us-east-2): keep `SiteUrl` at its previous value.** The template declares ONE
callback and ONE logout URL per app client (`${SiteUrl}/auth/callback`), but
the live client carries four of each (localhost, `learner.quantumenv.dev`, the
amplifyapp host, `quantumlearner.dev`), added by hand during the domain flip.
CloudFormation only rewrites a resource whose resolved properties changed, so a
change set built with `UsePreviousValue=true` for `SiteUrl` (and for the Google
client id/secret) leaves the client alone; the change set's resource list must
NOT contain `UserPoolClient` — if it does, stop, or Google sign-in on the
canonical domain breaks. Declaring all four URLs in the template is the real
fix and is still owed.

**`docs/account-migration-runbook.md`'s destination was re-pointed to QL-Prod
(2026-08-27).** It was written 2026-07-18 to blue-green from the Altivum original
account into an *Altivum* account also named "Quantum Learner" — a different
account from Quantum Learner - HQ, in a different org. What remains stale is the
runbook's **body**: roughly 54 references still name the retired
altivum-mgmt/quantum-learner profile chain. That is deferred to Phase 2 planning,
and it fails closed today — altivum-mgmt cannot assume into a Delta Centric
account, so an unedited step simply cannot execute rather than executing against
the wrong org. Two orgs each containing a "Quantum Learner" account is exactly the
name-collision trap the design-system and Stripe sections warn about elsewhere in
this file.

## Monetization — the settled model

Founder decisions, settled 2026-08-03 against a verified cost basis. `PRODUCT.md` carries
product truth; this is the operative short form. **Do not soften, re-derive, or "improve"
these** — re-litigating monetization has cost this project more time than any other topic.
This file holds the rules only. Published figures live in `web/src/lib/pricing.ts`; cost
drivers in `docs/pricing-cost-basis.md`; commercial terms in neither — see rule 6.

### Stripe account — verify before every write

Quantum Learner billing lives on **exactly one** Stripe account: **QDEV INC**,
**`acct_1UhI4x68J6MMvcsd`** (live; recorded 2026-12-26 and empty on that day: no products,
prices, webhook or customers). The owner's Stripe login also controls other businesses,
**Altivum Logic** (`acct_1Rm6Rr000wqzRfNl`) and **Tj-Scents** among them, and writing prices
to one of those is silent and easy.

**Its sandbox has not been created.** `SANDBOX_ACCOUNT` in `scripts/stripe/lib/accounts.mjs`
is the one place to record the id; until it is filled in, `--expect-account sandbox` and
every sandbox write refuse and say so. The accounts Learn billed through before (the earlier
live account, its sandbox, and a sandbox id that was never provisioned) are **retired**. That
file lists their ids so the scripts can refuse them, and `scripts/stripe/accounts.test.mjs`
fails if one appears anywhere else outside three dated documents.

Every script takes `--expect-account live` / `sandbox` and refuses a mismatch rather than
trusting a written-down id. Keys come from the `STRIPE_API_KEY` environment variable, never
from a command line, a file or this repo.

**Confirm identity before any mutation; never infer it from a CLI profile, an MCP session,
or a previous conversation:**

```sh
read -rs STRIPE_API_KEY && export STRIPE_API_KEY     # paste the key; it is not shown or saved
curl -s https://api.stripe.com/v1/account -K <(printf 'user = "%s:"\n' "$STRIPE_API_KEY") \
  | jq -r '"\(.id)  \(.settings.dashboard.display_name)"'   # acct_1UhI4x68J6MMvcsd  QDEV INC
```

The Stripe MCP authenticates independently of that key — verifying one proves nothing about
the other. Re-check the MCP with `get_stripe_account_info` after every re-authorization.
**Never place a live key in a `stripe` CLI profile**: the CLI redacts `*_api_key` in place
and destroys the secret. Use `STRIPE_API_KEY` in the environment, or the `curl -K <(printf …)`
form above, so the key is never an argument of a command.

**Every `stripe` CLI profile on this machine currently points at the WRONG account.**
`default`, `ql-live-admin` and `quantum-learner` all resolve to `acct_1Rm6Rr000wqzRfNl`
(Altivum Logic, the agency account). A profile name is not evidence. Verify identity per
call, or use the scripts under `scripts/stripe/`, which take `--expect-account` and refuse
to act on a mismatch.

### Evaluate in the sandbox. Always. Then live.

**Anything Stripe gets exercised in the sandbox before it is
believed about live.** Sandbox runs real Checkout, real webhook deliveries, real refunds
and real disputes, so "tests pass but the path cannot be exercised end to end" is never a
true statement about this integration — it only ever meant the sandbox had not been built.
The closer sandbox is to live, the more a green sandbox predicts a green live.

- `scripts/stripe/provision-catalog.mjs` creates the products, prices and billing portal
  configuration in the sandbox or, with `--confirm-live`, on live. It is a dry run unless
  told to write.
- `scripts/stripe/provision-sandbox.mjs` builds the whole sandbox: products (including `ql_credits` by
  that literal id — `CUSTOM_TOPUP_PRODUCT` needs it or custom top-ups 500), one price per
  `CATALOG` lookup key, and a webhook endpoint carrying **all nine** `REQUIRED_WEBHOOK_EVENTS`
  pinned to the SDK's own `apiVersion`. Idempotent; refuses any `sk_live_` key outright.
- **The Dashboard cannot pin an arbitrary API version and `api_version` is creation-only.**
  Create endpoints through the API, or the payload shape follows the account default and
  moves under a deployed handler — which is exactly how `invoice.subscription` moved under
  `parent.subscription_details` and broke credit granting once already.
- `stripe trigger` is near-useless here: its fixtures carry no `client_reference_id` and no
  `metadata`, so `checkout.session.completed`, `invoice.paid` and both subscription events
  no-op silently against this handler, and there are no dispute fixtures at all. Drive the
  real `/checkout` route. Force renewals with test clocks (advance twice — the renewal
  invoice sits in `draft` for ~1h of simulated time). Win a dispute with
  `evidence[uncategorized_text]=winning_evidence` + `submit=true`.
- Sandbox retries deliveries **3 times over a few hours**, not 3 days. Use
  `stripe events resend` as the forcing function, and to prove idempotency for real.

### Two guards for what the repo cannot see

The Stripe Dashboard is not in the repo, so no test in the repo can see it, and both halves
had drifted when first checked on 2026-08-17. Run these against **both** accounts:

- `scripts/stripe/check-webhook-parity.mjs` — subscribed events vs `REQUIRED_WEBHOOK_EVENTS`,
  plus a pinned `api_version`. Live was subscribed to **4 of 9**: `charge.refunded` and both
  dispute events were absent, so the whole clawback path was dark in production. `index.test.mjs`
  R9 compares the code's list to the code's `switch` and can never catch this.
- `scripts/stripe/check-catalog-parity.mjs` — products and prices vs `CATALOG` + `TIERS`,
  including product **descriptions**, which are customer-facing at Checkout and therefore a
  rule 13 surface sitting outside every rule 13 guard.

### The shape of the business

1. **Free to learn, forever.** Curriculum, browser simulator, playground, glossary, review
   queue and cross-device sync are free with a free account, permanently. Learning never
   moves behind the wallet.
2. **Free accounts get no credits**, and therefore no metered AI and no QPU runs. The one
   exception is a **hard-capped tutor trial: 10 lifetime Haiku questions**, implemented as
   its own counter, **not** a wallet grant — so the "every credit was paid for" invariant
   and the credit-writer allowlist stay intact. A few cents of cost per signup, once, with
   no recurring exposure.
3. **Money is charged only for what costs real money**: AI inference and paid cloud compute
   (QPU runs, managed simulators). Name those surfaces plainly; never hide a metered
   surface behind the word "free."
4. **One wallet, dollar-pegged: 1 credit = $0.01, always.** The peg is what the buyer pays
   and never moves; prices move in credit terms. Money is integer micro-dollars
   (`MICROS_PER_CREDIT = 10_000`), and credit conversion rounds **up** so a fraction of a
   cent is never dispensed free.

### The margin rule — load-bearing, do not vary

5. **Every metered surface debits at the same markup over true cost.** One wallet means the
   *lowest* markup sets the effective margin: if the tutor and the QPU carry different
   markups, every rational learner spends their credits exclusively on whichever is cheaper,
   and real cost per subscriber rises accordingly. Never introduce a metered surface at a
   markup that differs from the others.
6. **This repo is PUBLIC. No markup constant, cost basis, or margin math belongs in it** —
   not in code, not in comments, not in docs. Published prices in `web/src/lib/pricing.ts`
   are pre-marked-up literals; the spread lives in the founder's private notes and in
   deployed configuration, never in version control. `web/__tests__/lib/pricing.test.ts`
   asserts only that published rates cover provider list rates, which is the strongest
   claim that can be made here without disclosing the spread.
7. **Fail toward undercharging.** Where metering is uncertain, the learner is charged less,
   never more.

### Verified cost basis

**Cost drivers are documented in `docs/pricing-cost-basis.md`, not here**, and commercial
terms are in neither (see rule 6). Duplicating figures into an instruction file is what the
prose-drift guard (`tests/test_pricing_prose.py`) exists to prevent — it derives the valid
set from `lib.utils.cost.PRICING` and fails on any prose figure that is not derivable from
the live table, so an instruction file must never become a second source of truth.

Two facts from it that change how you write code, and are worth carrying in your head:

- **The tutor is no longer on Amazon Bedrock** (2026-08-17). Bedrock never entitled this
  account to the paid roster — `converse` returned "not available for this account …
  contact AWS Sales" for sonnet-5, opus-5 and fable-5, so every tier above free was
  unreachable there. It now calls Anthropic's first-party API. Note the trap, because it
  generalizes: `list-foundation-models`, `list-inference-profiles` **and**
  `get-foundation-model-availability` all reported those models present and `AUTHORIZED`.
  Availability describes the model in the region, not the account's entitlement to invoke
  it. Only an actual call is evidence.
  - Consequence for cost: the old Bedrock note here said Claude billed as separate AWS
    Marketplace SKUs invisible to the Price List API, so cost had to be re-derived from
    Cost Explorer. That is no longer the tutor's problem — Anthropic publishes the rate
    and returns exact per-response usage, so `RATES` in `tutor-billing.mjs` is a verified
    cost basis rather than a placeholder. The Bedrock caveat still applies to anything
    else in this account that uses Bedrock.
- **Tutor cost is input-dominated**: `buildSystemPrompt` embeds the whole lesson text while
  output is capped per model (`MAX_OUTPUT_TOKENS`). Prompt caching is therefore not
  optional, and any edit that makes the system prefix vary per request silently destroys
  it. The minimum cacheable prefix is **per model and not monotonic** — 4,096 tokens on
  haiku-4-5 but 512 on opus-5 — and under the minimum the request is accepted and simply
  does not cache, with no error. Measure with `lambda/tutor/probe-tokens.mjs`.

### Prices

8. **Tiers, grants and published rates are defined in `web/src/lib/pricing.ts` (`TIERS`,
   `HARDWARE_RATES`, `TUTOR_RATES`) and mirrored server-side by `CATALOG` in
   `lambda/stripe/catalog.mjs`.** Those two must stay in lockstep — a test asserts it. Do not
   restate the numbers anywhere else, including here.
9. **QPU debits at the same markup as the tutor.** This supersedes the 2026-08-02 "published
   sheet stands" decision and closes the two-rate-table divergence — the Lambda debits raw
   cost today, capturing no margin at all.
10. **Credit expiry.** Subscription credits roll over, capped at 3x the monthly grant.
    **Purchased top-ups never expire** — that promise is kept. Spend order is
    expire-soonest-first. Not yet implemented; needs `expiresAt` on WALLET# rows.
11. **No free credits. Ever.** Every credit in a wallet was paid for — no starter grants, no
    promos, no sponsored hardware. A new learner's lifetime QPU allowance is `0`
    (`LIFETIME_CAP_MICROS`), and a zero cap alone is not sufficient: the `effectiveCap > 0`
    guard is load-bearing. Sole exception: the Founding Ten gift (1,000 credits x 20).

### Guardrails

12. **A subscriber's total cost to serve is bounded by their granted plus purchased
    credits, and purchases are prepaid.** That bound is what makes it structurally
    impossible to lose money on a subscriber. Any proposal that breaks the bound — an
    unmetered surface, an unbounded grant, credit issued without payment — is wrong
    regardless of how good the growth argument sounds.
13. **Never advertise what the deployed system cannot do.** The pricing page is test-guarded
    on rendered text in both locales. Before shipping a tier bullet, grep for the
    implementation. Credit counts and prices belong in `TIERS`, never hardcoded into i18n
    copy — that shipped once and rendered a new price beside a stale grant.
14. **Ordering rule: buying must work before metering turns on.**
15. **The storefront stays closed** (`NEXT_PUBLIC_SALES_OPEN` is not `1` in the live Amplify
    env; `NEXT_PUBLIC_BILLING_URL` stays set once anyone has a plan, because the Manage
    billing button depends on it) until the open work below is done. Closed is a decision, not an oversight.
16. **Hard spend fences are a design commitment**: one device (IQM Garnet, eu-north-1), a
    per-run shot ceiling, a global daily kill switch, and a pedagogical entitlement gate —
    the learner prices the run and the server re-computes the true cost before any spend.
    All four are constants in `lambda/qpu/qpu-core.mjs`; read them there.

### Open work to reopen the storefront

- ~~FIRST — the shipped copy is now false~~ — **copy corrected 2026-08-17** (live once the
  next Amplify deploy from main ships). The sponsorship family was **14 keys in `en.ts` and
  14 in `es.ts`** — the "12 in es" previously recorded here was stale; parity was already
  full. 12 of the 14 now state the present truth ("hardware runs are not currently
  available"; the credentials wall states the ladder plan without claiming an allowance
  funds it), and the privacy page names **Anthropic**, not AWS Bedrock, as the tutor's
  processor in both locales. Deliberately kept, because they are true for their only
  audience: `credentialsUi.outOfReachDetail` ("remaining sponsored budget") renders only
  for grandfathered allowance-holders (`capMicros > 0` stamped on the ledger row), and
  `workspaceUi.outOfAllowance` is a refusal chip, not an advertisement (the submit panel's
  sponsor note is likewise conditional and stays). The pricing page's copy-honesty guard
  now **bars** `/sponsor|patrocinad/` across both locales and the metadata export — the old
  tests locked the promise's PRESENCE, which is exactly how it outlived the withdrawal.
  Still open: wire the funding path (wallet metering) before advertising hardware again.
- ~~Correct `RATES` to true Bedrock cost~~ — **done 2026-08-17**, by moving the tutor off
  Bedrock entirely. Anthropic's published rates are the cost basis on that provider, so
  `RATES` is now verified rather than a documented placeholder.
- ~~Read the shared markup from deployed configuration in both metering paths~~ — **done
  2026-08-17 (mechanism), metering still OFF.** Both stacks read the SAME Secrets Manager
  secret through the SAME env key (`RATE_CARD`, parameter `RateCardSecret`, default `""`),
  resolved by CloudFormation at deploy time; both kernels REQUIRE the injected factor and
  throw rather than default to raw cost (raw cost is itself a divergent rate — rule 5).
  Absent/garbled config = refusal, alarmed by `quantum-*-rate-card-invalid`. This also
  closes the "QPU debits raw cost" item: the QPU converts through the same factor when it
  converts at all. Lockstep is guarded three ways: `web/__tests__/infra/rate-card-parity`
  (templates + handlers), `scripts/check-rate-parity.mjs` in `make drift` (deployed env,
  value-blind — prints hashes, never the value), and the reconciler deliberately carries
  no `RATE_CARD` (it refunds the `creditsCharged` recorded on the task row, never a
  re-derivation). **The cutover itself remains** (create the secret, set
  `RateCardSecret` + `WalletTableName` on both stacks in one deploy, re-run parity) and
  it is blocked behind rule 14 (buying must work first), the tier gate below, and two
  things the mechanism exposed:
  - **The QPU confirm step quotes a client-derived figure** (`web/src/lib/qpu-budget.ts`
    re-derives credits from raw cost, and rule 6 means the client can never hold the
    factor). Under any deployed factor the confirm screen would understate the debit —
    the server must publish the priced quote and the panel must render it BEFORE the
    flip. Its own comment claims quote-must-equal-debit; that claim is only true today
    because both are off.
  - **The published hardware sheet and a single scalar factor need reconciling.** The
    published per-task and per-shot credit figures do not stand in one common ratio to
    the provider's two list rates (both sets are public; the arithmetic stays out of
    this file), so no single factor reproduces the sheet exactly, and integer-credit
    debits can exceed a fractional advertised figure. Decide once at cutover: derive
    the published display figures from the same factored formula the server debits
    with, or pick the factor so every debit stays at or under the sheet (rule 7/13
    direction) and update the sheet's figures — including `TUTOR_RATES`'
    `typicalCreditsPerQuestion`, which today matches RAW-cost typical charges and goes
    stale under any factor above 1.
- ~~Gate the tutor on tier, add the free-trial counter, drop `free` from the `ROSTER`~~ —
  **built 2026-12-26, switched off.** `lambda/tutor/tutor-handler.mjs` decides who may ask
  and holds the credits before the model is called; `tutor-store.mjs` keeps the holds and
  the trial counter. The site shows the tutor only with `NEXT_PUBLIC_TUTOR_URL`,
  `NEXT_PUBLIC_TUTOR_METERED=1` and sign-in all set.
- **Create the `quantum-tutor` secret and deploy the tutor.** The handler now reads its
  Anthropic API key from Secrets Manager (`SECRET_ID`, default `quantum-tutor`) as
  `{"apiKey": "..."}`. Until that secret exists AND the stack is redeployed, git and the
  deployed function disagree and `make drift` reports it — correctly. The old Bedrock IAM
  grant and the `ModelId`/`FoundationModelId` parameters are gone from the template.
- Credit expiry with expire-soonest-first spend ordering. **DO NOT implement this by
  writing `expiresAt` onto WALLET# rows, which is how this item read until 2026-08-17.**
  The wallet table has DynamoDB **TTL ENABLED on the attribute `expiresAt`** (verified:
  `aws dynamodb describe-time-to-live --table-name quantum-stripe-wallet` returns
  `ENABLED`/`expiresAt`). Today only EVENT# idempotency rows carry it, which is exactly
  why it is safe. Putting it on a WALLET# row makes DynamoDB **delete the learner's whole
  wallet** at that timestamp — balance, tier, subscriptionStatus, clawbackOwedCredits —
  silently, with no application code involved and nothing to alarm on. Purchased credits
  must never expire (rule 10), so this would also break the one promise the wallet makes.
  Use a differently-named attribute (per-lot rows, or `creditLotsExpireAt`), or move the
  TTL specification onto an attribute only EVENT# rows can ever have.
- ~~Resolve the open product question in `docs/pricing-cost-basis.md`~~ — answered in code
  2026-12-26: the plan decides which tutor models a member can use.

**Merging is not shipping — now guarded, not remembered.** The deploy lag closed 2026-08-05:
all 9 Lambdas match git, `make drift` reports it locally, and `.github/workflows/drift.yml`
runs daily at 13:00 UTC via the read-only OIDC role `quantum-ci-drift-check` (repo variable
`AWS_DRIFT_ROLE_ARN`; the job skips cleanly if unset). Still true, and deliberate: the live
tutor is **free and unmetered** (`UserPoolId`/`WalletTableName` both `""`) and the live QPU
function has **no wallet metering**.

## Design system — the Quantum Design System

**Changed 2026-12-06.** The site is built on the **Quantum Design System**, the
system quantumdev.io uses (Claude Design project "Quantum Design System";
`DESIGN.md` and `tokens/` in `QDev-Inc/qdev-home` are the working reference).
It replaces the black-and-gold "Instrument" theme. The rules that change how you
write code:

- **Monochrome.** White, satin black and a cold grey ramp. There is no accent
  hue: `--accent` is ink. No gradient, glow, drop shadow or fog. Status
  (right, wrong, caution) is tonal and must carry a label or an icon.
- **Semantic tokens only.** `web/src/styles/qds/` holds byte-for-byte copies of
  the system's token files; do not edit them, re-copy them. Colour in a
  component is a token (`text-(--text-secondary)`, `border-(--bd)`), never a
  raw palette utility: `__tests__/caption-contrast.test.ts` fails on any
  `text-gray-*`, `bg-white` and the like, and `__tests__/token-contrast.test.ts`
  computes real contrast for the tokens in both themes.
- **Two themes, light by default.** The system's root is dark;
  `[data-theme="light"]` on `<html>` is light. next-themes writes both
  `data-theme` (the token set) and the `dark` class (Tailwind's `dark:`
  variant). The OS setting is not consulted.
- **Type.** Sora for display and UI, Jost 400 uppercase +0.05em for names only
  (`.lockup`), JetBrains Mono for anything machine-shaped. Self-hosted from
  `web/src/fonts`. Sentence case everywhere else; no emoji.
- **Shape and motion.** Radii of 2, 3, 4 and 6px, no pills. Nothing enters,
  slides, bounces or scales; hover and press change colour over 120ms.
- **Layout.** A 56px nav on a hairline, content hung from the page edge at 32px
  (20px below 768px), sections separated by hairlines and space.

**State with one ink.** Because there is no hue, every state that used to be a
colour is now a different FORM, and new work must follow the same rule:

- a selected option is filled; the true answer after a reveal wears a solid
  outline and a check before its label; a wrong pick a dashed outline and a
  cross (`OPTION_TONE` in `quantum/answer-ui.tsx`);
- a verdict panel is headed by its word, "Solved" or "Not quite"
  (`VERDICT_LABEL`), with a solid left rule for right and a dashed one for
  wrong;
- caution is a dashed outline (`CHIP_TONE.warn`, the paused wallet badge);
- a negative magnitude is a hollow bar where a positive one is filled;
- an earned medal is a filled disc, a locked one a dashed ring;
- a chapter that has been read is a filled square, an unread one a hollow square.

**Where the system's values are written as literals**, because the consumer
cannot read a CSS variable: the code editor's themes (`src/lib/editor-theme.ts`,
bound to the token file by a test), the 3D Bloch sphere's ring grey, and the
browser-chrome `themeColor` in `layout.tsx` (also bound by a test). The social
card is rendered from `scripts/og/share-card.html` by `scripts/og/render.mjs`.

**The home page's 3D figures** (`web/src/components/welcome/scenes.tsx`) are
three.js: a dilution refrigerator and a Bloch sphere, in ink, turning at the
QDEV mark's speed, with a pause control. `scene-frame.tsx` owns loading,
visibility, the pause and the still that stands in before three.js loads. After
changing a scene, re-render the stills with `scripts/scenes/render-posters.mjs`.

**Lessons render as chapters** (`web/src/lib/rehype-chapters.ts`,
`web/src/components/lesson-chapters.tsx`). The renderer wraps each `##` section
of a guide in a chapter that opens and closes; a `##` section of ten minutes or
more with two or more `###` parts lists its parts as the chapters instead. A
guide needs no markup for this, but its heading structure now decides how the
lesson is paged, so keep one idea per `##`. Reading position is stored under
`ql-read:<lesson>`, outside `qc:*` on purpose: it is a bookmark for this
browser and does not sync.

**A lesson's checks** are its review cards: each `qchallenge`, `qpredict`,
`qblochtarget`, `qcostestimate`, `qdebug`, `qexpect` and `qcard` fence, and each
question of a `quiz`. The site marks every one, and nothing on Learn is free
text a learner marks alone: a `quiz` question and a `qcard` carry a `check`
(`web/src/lib/answer-check.ts`) that is one option, every true option, or
numbers with a tolerance, and each wrong option says why.
`web/__tests__/content/checked-questions.test.ts` holds both guides of a lesson
to the same questions. The foot of a chapter lists its checks as squares, and
the sidebar and /workspace count them per section from
`web/src/lib/check-map.json`. After adding, moving or removing one, run
`npm run gen:check-map` in `web/`; a test fails until the map matches both
`GUIDE.md` and `GUIDE.es.md`. Two words (`web/src/lib/check-progress.ts`): **tried** means an answer was
graded, and **retained** means what it already meant on the Runbook, an
interval of three weeks or more. A circuit check enters the schedule only
when solved, so one answered wrong and left is marked under `ql-tried:<owner>`
(`web/src/lib/check-attempts.ts`): it counts as tried, never syncs and never
touches the schedule. Keep every check under a `##` heading, at the top level
of the guide (not inside a list or a quote), or it gets no square or no count;
the map's test fails on both. A section is still "complete" when its chapters
are read.

**Still owed.** The signed-in nav (the account menu beside the links) has not
been looked at with a real session. `.glass` is now simply the card recipe (a
surface and a 1px outline) and keeps its old name.

The two claude.ai projects named "Quantum Learner Design System"
(`eefe2a41-…` generated, `ed6de090-…` commissioned) and the `make design-sync`
tooling describe the retired theme. Do not sync either from this repo until
that tooling is retargeted or removed; `.design-sync/NOTES.md` has the history.

## Development Guidelines

- Always use the local simulator (`LocalSimulator()`) for development and testing
- Only suggest running on real QPU hardware if the user explicitly requests it
- When QPU usage is requested, always include a cost estimate before execution
- Use PennyLane for variational and hybrid quantum-classical algorithms
- Follow the numbered directory progression when suggesting learning next steps
- Reference AWS Braket documentation for device-specific constraints

## Structure

- `00-linear-algebra/` through `06-hybrid-jobs/` — Progressive learning sections. The two
  on-ramps are `00-linear-algebra` (matrix arithmetic by hand, NumPy only) and `00-prereqs`.
- `lib/` — Shared Python library (circuits, utils, hardware abstraction). `lib/grading.py` is the browser-safe exercise self-check runtime (`with check("Exercise N"):`). `lib/jobs` is the stand-in for the Hybrid Jobs service: `SimulatedJob.create(...)` takes `AwsQuantumJob.create`'s arguments and runs the entry point in-process, and `run_entry_point` replaces a subprocess. It imports nothing from `braket`, so it behaves the same under the real SDK and in the browser.
- `qcsim/` — The pure-NumPy stand-in for the Braket SDK that notebooks run against in the browser (`qcsim/API.md` lists exactly what it implements). Anything added to it needs a parity test against the real SDK (`tests/test_qcsim_parity.py`, `tests/test_qcsim_hybrid_parity.py`).
- `infra/` — CloudFormation templates and setup scripts
- `tests/` — Pytest suite for lib/ (runs on local simulator only). `tests/solutions/` holds one canonical-answer file per notebook; `tests/test_exercise_checks.py` executes every notebook with those answers injected (checks must pass) and unsolved (checks must not pass).

## Browser-runnable notebooks

A notebook marked `<!-- browser-runnable -->` runs under Pyodide against `qcsim`, and `scripts/validate_runnable.py` holds it to what `qcsim` implements. Three rules that are easy to trip:

- **No AWS name outside `if RUN_ON_AWS:`.** `AwsQuantumJob` and `AwsDevice` import in the browser and raise on use. The guard must be the bare flag; the `else` branch is the one that runs.
- **No `subprocess`.** A browser kernel is one process. Use `lib.jobs.run_entry_point`.
- **An entry-point script must obey the real job contract**, because `SimulatedJob` enforces it: hyperparameters come from `get_hyperparameters()` as strings, the device from `AMZN_BRAKET_DEVICE_ARN`, `save_job_checkpoint` takes no job name, and a relaunched job resumes through `copy_checkpoints_from_job` plus the old job's name. Section 06's scripts had all four wrong until they were first run on 2026-12-12.

In section 06, notebooks 05 (openfermion) and 06 (pennylane) are local-only.

## Notebook exercises

Every curriculum notebook carries exercises in one convention (`docs/exercise-convention.md`): a prompt markdown cell (`### Exercise N` + two `<details>` hint tiers that steer without solving), a scaffold code cell (`# Exercise N:`), and a check code cell (`# Check Exercise N`) whose property-based asserts run through `lib.grading.check`. Each exercise has a canonical solution in `tests/solutions/<section>/<notebook>.py`; `make test` verifies the checks pass with the correct answer and fail unsolved. Edit notebooks with `nbformat`, never raw JSON.

## Key Commands

- `make setup` — Install all dependencies and validate AWS credentials
- `make lab` — Launch JupyterLab
- `make test` — Run test suite
- `make devices` — Show available Braket devices and their status
- `make cost` — Check current month's Braket spend

## Cost Awareness

These are **our** AWS costs for development work, not customer-facing prices. Published
customer rates live in `web/src/lib/pricing.ts` — see Monetization above.

Amazon Braket charges per-task and per-shot on real hardware. Always:
1. Prototype on local simulator first
2. Test on managed simulator (SV1) for larger circuits
3. Only move to QPU when the algorithm is validated
4. Check `make cost` regularly

Our costs, and the live fleet (verified 2026-09-04 against the Braket Price List API and
`deviceStatus`). **`make fleet` machine-checks this roster against `braket:SearchDevices`
in every region** (`scripts/check-device-fleet.mjs`, nightly via `device-fleet.yml`), so
treat it as checked rather than remembered — and re-run it before trusting a status here.

- Local simulator: Free
- SV1, DM1 (managed, ONLINE): $0.075 per minute
- TN1: **RETIRED in every region.** Still priced at $0.275 per minute and still in
  `DEVICES` so the simulator-ladder lesson survives; `run_circuit` refuses to dispatch to it.
- IonQ: $0.08 per shot + $0.30 per task. **Forte 1 is OFFLINE** (calibration, reversible);
  **Forte Enterprise 1 is ONLINE** at the same qubit count, gate set and rate. Aria and
  Harmony are retired.
- IQM: Garnet ONLINE at $0.00145 per shot + $0.30 per task. **Emerald is ONLINE and bills a
  DIFFERENT rate — $0.0016 per shot + $0.30 per task.** Never price an Emerald run off
  Garnet's number; `PRICING` keys them separately for exactly that reason.
- QuEra Aquila (analog only, ONLINE): $0.01 per shot + $0.30 per task
- Rigetti: $0.000425 per shot + $0.30 per task. **Cepheus-1-108Q is ONLINE** — the old
  "reference pricing only, nothing dispatchable" note no longer holds.
- AQT IBEX Q1 (eu-north-1, ONLINE): $0.0235 per shot + $0.30 per task. A provider the
  curriculum had never carried before 2026-09-04.

Per-task shot ceilings differ by device (Aquila 1,000; AQT 2,000; IonQ 5,000;
IQM 20,000; SV1/DM1/Rigetti 50,000). `shot_bounds()` in `lib/hardware/devices.py` is the authority.

## Dependencies

Managed via pyproject.toml. Key packages:
- `amazon-braket-sdk` — Core SDK
- `pennylane` + `pennylane-braket` — Variational algorithms
- `openfermion` + `openfermionpyscf` — Quantum chemistry

## Web App (`web/`)

### Stack
- Next.js 16 + React 19, static export via `output: "export"`
- Tailwind CSS v4 (PostCSS plugin) — uses `@theme inline` for compile-time tokens
- Fonts: Sora (display and UI), Jost (lockups) and JetBrains Mono (code/data), self-hosted from `web/src/fonts` and declared by `web/src/styles/qds/fonts.css`
- Themes: `next-themes` writes `data-theme` and the `dark` class; light is the default. `@variant dark (&:where(.dark, .dark *));` in globals.css
- Deployment: AWS Amplify (auto-deploys from git push, `amplify.yml` at repo root)
- Optional lesson tutor ("Ask the margin"): a streaming Lambda in `lambda/tutor/` calling Anthropic's first-party API (deploy separately; see its README). The `<AskTutor />` affordance stays hidden until `NEXT_PUBLIC_TUTOR_URL`, `NEXT_PUBLIC_TUTOR_METERED=1` and the sign-in settings are all set in Amplify env, so the static site is unaffected when any is absent.

### Key Patterns
- The design system's token files are imported unlayered, so where a token shares a name with a Tailwind theme variable the system's value wins: `text-sm` is 13px, `rounded-lg` is 6px, `max-w-md` is 960px. The list is at the top of `globals.css`. For a fixed width use an arbitrary value (`max-w-[28rem]`).
- `@theme inline` values compile statically — they cannot be overridden at runtime via CSS classes. Colour tokens resolve per theme by themselves; reach for `dark:` only where two themes need different tokens.
- **Spanish has its own URLs for the public pages.** The home page, the glossary and its term pages, pricing, privacy and the changelog exist at `/es/…`; `web/src/i18n/routes.ts` is the one list, read by the auth wall, the sitemap, every link and the language selector. Under `/es` the URL decides the language, at build and in the browser; on every other page the saved preference (`qc:locale`) does. Link to a page on that list with `LocaleLink` or `TransitionLink`, never a bare `next/link`, or a Spanish reader is sent to the English URL. A new public page that should exist in Spanish needs three things: its path in `routes.ts`, a page under `web/src/app/es` with Spanish metadata, and `languageAlternates` on both pages (a one-way hreflang is ignored). `postbuild` runs `scripts/i18n/set-es-lang.mjs`, which marks the exported `/es` files `lang="es"` and fails the build if it finds none.
- Things pinned under the header use `--site-nav-h` (57px at every width: the bar and its hairline; below lg the links row scrolls away with the page).
- **The lesson's notebook cards read the lab's storage, and only read it.** `build.sh` stamps each served notebook with `metadata.ql.version` (a hash of the cells the course wrote, leaving out what the staging injects, so a section gaining a notebook does not mark saved copies older; raise `VERSION_EPOCH` in `prepare_notebooks.py` when an injected fix must reach saved copies) and publishes `/lab/ql-notebooks.json` (version and exercise count per notebook; check cells must be numbered 1 to m). `src/lib/lab-saves.ts` compares that with the copies the lab saved in IndexedDB (`JupyterLite Storage - /lab/` > `files`): a copy with another stamp, or none, is an older copy (dashed outline, label, reset steps: delete the file in the lab's file browser); a current copy's `[check] Exercise N: correct.` outputs become filled squares. Results trail the lab until it saves (every two minutes, or Ctrl+S); the lesson reads again every 15 seconds while visible and when its tab comes back. Never write to that database from the site, and never call `indexedDB.open` on it outside `openLabDatabase`, which aborts rather than create it. A site built without the lab has no index and the cards say nothing. `e2e/lab-results.e2e.ts` pins the format against the real lab.
- After editing `globals.css` under `next dev`, a stale stylesheet is usually the dev cache: stop the server and delete `web/.next`.

### Commands
- `npm run dev` — Start dev server (port 3000)
- `npm test` — Run Jest unit suite (170+ suites)
- `npm run test:e2e` — Playwright in-browser smoke (separate runner; needs `npm run build` first). Boots real Pyodide in the JupyterLite lab and runs a browser-runnable notebook end-to-end. See `web/e2e/README.md`.
- `npm run build` — Static export (110+ pages)
- `npm run lint` — ESLint check

Each serverless backend in `lambda/` (tutor, sync, qpu, review-email) has its own offline handler test: `cd lambda/<name> && npm ci && npm test` (`node --test`; AWS clients stubbed).
