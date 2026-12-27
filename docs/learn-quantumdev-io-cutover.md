# Putting Learn on learn.quantumdev.io

Status on 2026-12-07: **live.** `https://learn.quantumdev.io` serves the site from a new Amplify app in the QDEV account, built from `main` with no environment variables, so it runs with no backend. The founder followed step 2 below, and Amplify accepted `learn` as a subdomain (step 6) without the fallback. Checked from outside on 2026-12-07: the home page, a section page, the playground, the glossary and the privacy page answer 200 in both themes with no console errors and no third-party requests, both 3D figures draw, and `01-first-circuit.ipynb` runs to its expected output under Pyodide.

What follows is kept as the record of how it was done, and as the steps for a rebuild. "After the name resolves" is the work still owed.

## What is decided

The founder decided these on 2026-12-06.

- **Address.** `learn.quantumdev.io`. The `.dev` domains were retired on 2026-10-31.
- **Accounts start from a clean slate.** Learners sign in with their QDEV account. No account from an earlier user pool carries over, so there is no migration of users, progress, wallets or badges.
- **Billing moves to a different Stripe account.** It is QDEV INC, recorded on 2026-12-26 in `CLAUDE.md` and `scripts/stripe/lib/accounts.mjs`. The accounts Learn billed through before are retired, and the scripts refuse them. The new account's sandbox has not been created, so every sandbox command refuses until its id is recorded in that same file.
- **Merge order.** Amplify builds `main`. The app's first build ran from the earlier `main`; pull request #274 was merged after it went green, and the next build carried the redesign.

## What the site needs to run

The site is a static export. With no build-time settings it runs in full: every lesson, the in-browser notebooks, the playground and the glossary, with progress kept in the browser. Sign-in reads "coming soon", the tutor is hidden, and the store is closed. Each backend switches on later through build-time settings. A setting takes effect when the site is next built.

| Setting | Switches on |
| --- | --- |
| `NEXT_PUBLIC_COGNITO_USER_POOL_ID`, `_CLIENT_ID`, `_DOMAIN`, `NEXT_PUBLIC_AWS_REGION` | Sign-in with a QDEV account. All four, or it stays off. It closes no page: lessons, the playground, review and the workspace stay open to everyone |
| `NEXT_PUBLIC_REQUIRE_ACCOUNT`, set to `1` | The account wall: lessons and tools ask for an account. Leave it out: lessons stay open unless the founder decides otherwise |
| `NEXT_PUBLIC_SYNC_URL` | Progress sync across devices, for people who sign in |
| `NEXT_PUBLIC_TUTOR_URL` with `NEXT_PUBLIC_TUTOR_METERED` set to `1` | The lesson tutor, and the copy that says what credits buy. Both are needed, and sign-in too |
| `NEXT_PUBLIC_QPU_URL` | Hardware submission |
| `NEXT_PUBLIC_FEEDBACK_URL` | The feedback form at the foot of each lesson. Needs no sign-in, so it can go on at any time (`lambda/feedback/README.md`) |
| `NEXT_PUBLIC_REVIEW_PREFS_URL` | Review reminder emails. **Do not set it yet.** The sender needs the learner's email address, and QDEV gives Learn none |
| `NEXT_PUBLIC_BILLING_URL` | The wallet and the Manage billing button for signed-in members |
| `NEXT_PUBLIC_SALES_OPEN`, set to `1` | The store. It needs `NEXT_PUBLIC_BILLING_URL`, sign-in and both tutor settings, and the build fails while any of them is missing. Remove it to stop selling and leave members able to cancel |

So the name can resolve before any backend exists.

## The steps

`quantumdev.io`'s DNS zone is in Route 53, in the AWS account that serves quantumdev.io (the `qdev` CLI profile; its stack is `qdev-dns-quantumdev-io`). An Amplify app in that same account can write its own DNS records. An app in any other account cannot, and its records are added by hand.

### 1. Decide where the app runs

Check whether the earlier deployment still exists:

```sh
aws amplify list-apps --profile ql-prod --region us-east-2 \
  --query 'apps[].{id:appId,name:name,repo:repository,domain:defaultDomain}'
```

- **If it is gone, or you want a clean start (recommended):** create a new app in the QDEV account. Go to step 2.
- **If it exists and you want to keep it:** go to step 3.

A clean start fits the other decisions. The earlier app is tied to the old user pool, the old Stripe account and a repository address that has since moved.

### 2. A new app in the QDEV account

In the Amplify console of the QDEV account, in us-east-2:

1. **Create new app**, **GitHub**, repository `QDev-Inc/quantum-computing`, branch `main`.
2. Tick **My app is a monorepo** and enter `web` as the root directory. This sets `AMPLIFY_MONOREPO_APP_ROOT=web`. The build settings come from `amplify.yml` at the repository root; do not edit them in the console.
3. Add no environment variables.
4. Save and deploy. The first build takes longer than later ones because it builds the in-browser notebook environment.
5. Open the app's `amplifyapp.com` address and check the home page, a lesson, and "Run in browser" on one notebook.
6. **Hosting, Custom domains, Add domain.** Enter `quantumdev.io`. Remove the root and `www` rows Amplify offers, and add one subdomain: prefix `learn`, branch `main`. Because the zone is in this account, Amplify creates the certificate and the DNS records itself.
7. Wait for the domain's status to read **Available**. Certificates have taken 7 to 15 minutes.

**If Amplify refuses the domain.** quantumdev.io's own Amplify app, in this same account, already holds an association for `quantumdev.io`. AWS's documentation does not say whether a second app in the same account may hold a subdomain of that domain. On 2026-12-07 Amplify accepted it, so this fallback was not needed. If step 6 is ever refused, add the domain as the full name instead: enter `learn.quantumdev.io` as the domain, with an empty prefix on `main`. Amplify finds no hosted zone of that exact name, so it prints two records for you to add to the `quantumdev.io` zone by hand: the certificate's validation CNAME, and `learn.quantumdev.io` as a CNAME to a CloudFront name. From the command line:

```sh
aws amplify create-domain-association --app-id <new app id> --domain-name learn.quantumdev.io \
  --sub-domain-settings prefix=,branchName=main --profile qdev --region us-east-2
aws amplify get-domain-association --app-id <new app id> --domain-name learn.quantumdev.io \
  --profile qdev --region us-east-2 \
  --query 'domainAssociation.{status:domainStatus,cert:certificateVerificationDNSRecord,subs:subDomains}'
```

### 3. Keeping the earlier app (another account)

```sh
aws amplify create-domain-association --app-id <app id> --domain-name quantumdev.io \
  --sub-domain-settings prefix=learn,branchName=main --profile ql-prod --region us-east-2
aws amplify get-domain-association --app-id <app id> --domain-name quantumdev.io \
  --profile ql-prod --region us-east-2 \
  --query 'domainAssociation.{status:domainStatus,cert:certificateVerificationDNSRecord,subs:subDomains}'
```

Amplify in this account cannot write to the zone. Add the two records it prints to the `quantumdev.io` zone from the QDEV account, then wait for **Available**. AWS treats this as a cross-account association and verifies ownership by itself when the request names a subdomain, as this one does. If it answers "The requested domain cannot be used by this AWS account", follow "I get a 400 error for cross-account domain association" in Amplify's custom-domain troubleshooting page. Point the app at `QDev-Inc/quantum-computing` if it still builds from the repository's earlier address, and clear its `NEXT_PUBLIC_COGNITO_*` settings so the site does not offer sign-in to the retired user pool.

### 4. Check it

```sh
curl -sI https://learn.quantumdev.io/ | head -5                                    # 200
curl -sI https://learn.quantumdev.io/never-requested-$RANDOM | grep -i x-cache    # Miss
```

Then open it in a browser: the home page, one lesson in each theme, the playground, and one notebook in the browser.

### 4a. Serve the 404 page for a missing address

Amplify answers a missing path with the home page under a 404 status. The build writes a real page for this case to `/404.html`. In the Amplify console, under **Hosting, Rewrites and redirects**, add one rule and keep it last in the list:

| Source address | Target address | Type |
| --- | --- | --- |
| `/<*>` | `/404.html` | 404 (Rewrite) |

Check it with an address that does not exist: the page should read "This page does not exist".

### 4b. Trailing slashes and the agent files

Two more rules in the same console list, above the 404 rule:

| Source address | Target address | Type |
| --- | --- | --- |
| `/<*>/` | `/<*>` | 301 (Redirect) |
| `/learn` | `/` | 302 (Redirect) |

The first sends `/learn/01-foundations/` to the lesson page instead of the
directory that holds its markdown copy. Amplify keeps these rules in the
console, not the repository, so they are an operator change on the QDEV
account.

Then check that the headers in `customHttp.yml` reached the deployed site
(`docs/agent-access.md` explains each file):

```sh
B=https://learn.quantumdev.io
curl -sI $B/learn/01-foundations/index.md | grep -i -E '^content-type|^x-robots-tag'   # text/markdown; charset=utf-8 · noindex
curl -sI $B/es/learn/01-foundations/index.md | grep -i '^x-robots-tag'                 # noindex
curl -sI $B/llms.txt | grep -i '^content-type'                                          # text/plain; charset=utf-8
curl -sI $B/lab/files/01-foundations/notebooks/01-first-circuit.ipynb | grep -i '^content-type'   # application/x-ipynb+json
curl -sI $B/curriculum.json | grep -i '^access-control-allow-origin'                    # *
curl -sI $B/learn/01-foundations/ | grep -i '^location'                                 # /learn/01-foundations
```

### 5. Tell the rest of QDEV

- Done: `qdev-home` lists Learn as live and links to `learn.quantumdev.io`.
- Set the date of the newest entry in `web/src/lib/changelog.ts` and its Spanish twin to the day the site answered on the new name.

## After the name resolves

These are separate pieces of work, in this order.

1. **Sign-in with a QDEV account.** Follow "Turning sign-in on" below.
2. **Sync.** Deploy the stack fresh in the account that will run Learn, with `SiteOrigin=https://learn.quantumdev.io` (now the default) and the QDEV pool as its authorizer. Then set `NEXT_PUBLIC_SYNC_URL` and rebuild. Leave review emails off: their sender reads the learner's email address, which QDEV gives no app, so they need another design first.
3. **Billing.** Follow the runbook in `lambda/stripe/README.md`. It says who does each step, in order: Stripe settings and a sandbox, the products and billing portal, the stack in the QDEV account, the webhook, the end-to-end check in the sandbox, and then the same on live. It needs sign-in (step 1) first. Before the store opens, the member accounts in `qdev-home` must know the name of the function that ends a plan (`<prefix>-close-member`, the output `CloseMemberFunctionName`): `QDEV_LEARN_CLOSE_FUNCTION` in that repository's `scripts/env.sh`. Until it does, closing a QDEV account leaves a Learn plan running, while this site says that closing ends it. The store opens last, after the tutor. The rules in `CLAUDE.md` under "Monetization" still apply.
4. **The tutor.** Follow the runbook in `lambda/tutor/README.md`. It needs sign-in and the billing stack, whose wallet table it charges, so it comes after the deploy in step 3 and before the store opens. Credits are sold for tutor questions and nothing else.
5. **Hardware.** The Braket workload account and its spend fences are unchanged by the move. Whether they stay under the Delta Centric organization is undecided.

### Turning sign-in on

A learner presses "Sign in with your QDEV account", QDEV's own page takes the password, and the browser comes back to Learn. Learn receives the account's id and nothing else about the person: no email address, by the owner's decision of 2026-12-21. Accounts are made and closed on quantumdev.io.

`infra/workspace/cognito.yaml` in this repository creates a separate pool. It is retired and is not part of this.

**1. In `qdev-home`: Learn's app client.** An operator deploys the `accounts` stack with its workflow, staging first. The client allows exactly these, and Learn asks for exactly these; a difference of one character makes QDEV's page refuse the visitor:

| | Production | Staging |
| --- | --- | --- |
| Returns after sign-in to | `https://learn.quantumdev.io/auth/callback` | `http://localhost:3000/auth/callback` |
| Returns after sign-out to | `https://learn.quantumdev.io/` | `http://localhost:3000/` |
| May ask for | `openid`, `profile` | the same |

The two addresses are different on purpose. Sign-out ends QDEV's sign-in session too, then loads Learn's home page. An `amplifyapp.com` preview address is on neither list, so sign-in works only on the addresses above.

**2. Founder: four settings in Amplify.** Open the Learn app in the QDEV account, then **Hosting, Environment variables, Manage variables**, and add these. None is a secret; each one ends up in the page.

| Setting | Value |
| --- | --- |
| `NEXT_PUBLIC_COGNITO_USER_POOL_ID` | The output `UserPoolId` of the production `accounts` stack. Starts with `us-east-2_` |
| `NEXT_PUBLIC_COGNITO_CLIENT_ID` | The output `LearnClientId` of the same stack. The deploy prints it too |
| `NEXT_PUBLIC_COGNITO_DOMAIN` | The output `AuthDomainUrl` of the same stack, with or without `https://` |
| `NEXT_PUBLIC_AWS_REGION` | `us-east-2` |

The outputs are in the CloudFormation console: the `accounts` stack, **Outputs**. Do not add `NEXT_PUBLIC_REQUIRE_ACCOUNT`.

**3. Founder: build and look.** In Amplify, open `main` and press **Redeploy this version**. When it is done, check on `https://learn.quantumdev.io`:

- In a private window, a lesson, the playground, the review queue and the workspace open with no account.
- "Sign in" in the header leads to QDEV's page and back to where you started.
- The account menu reads "Your QDEV account". It never shows an address.
- "Sign out" ends on the home page. Press "Sign in" again: QDEV asks for the password, which shows that its session ended too.
- Do something in a lesson before signing in. After signing in, a notice at the top of the page offers to add it to the account.
- While signed in, open Learn in a second tab. It says you are signed in in another tab but not in this one: each tab signs in by itself, so that nothing else on the site can read the session. Sign in there too, then sign out in either: both are signed out.
- Cancel on QDEV's page, if it offers that: Learn says the sign-in was cancelled and offers another try.
- `https://learn.quantumdev.io/llms.txt` has a section called "Using a QDEV account", and "Accounts and sign-in are not open" is gone.

**4. To undo it,** delete the four settings and redeploy. Lessons and the progress in each browser are untouched.

**The order for everything.** Sign-in; then sync, which nothing else waits for; then the billing stack; then `QDEV_LEARN_CLOSE_FUNCTION` in `qdev-home`; then `NEXT_PUBLIC_BILLING_URL`; then the tutor and its two settings; then `NEXT_PUBLIC_SALES_OPEN`. Each step is checked before the next one starts.

## Addresses and subdomains

`quantumdev.io` is the only domain. `quantumlearner.dev` is no longer registered to the project, so every address on it is dead.

**Subdomains.** One is needed now: `learn.quantumdev.io`, created by step 2 or 3 above. None of the backends needs a name of its own; each is reached at an address AWS gives it. Review reminder emails, when they are switched on, need a sending domain that Amazon SES has verified. `updates.quantumdev.io` already sends QDEV's member mail through another provider, so either verify it with SES as well or give reminders a subdomain of their own.

**Email addresses.** The repository now uses only addresses QDEV already has.

| Address | Used for | Exists |
| --- | --- | --- |
| `info@quantumdev.io` | The privacy page's contact, and the default recipient of every alarm | Yes, per `qdev-home` |
| `support@quantumdev.io` | Reply-to on mail to members | Yes, per `qdev-home` |

A separate address for alarms, such as `alerts@quantumdev.io`, would keep them out of the inbox people write to. If you create one, set it as `AlertEmail` when each stack is deployed.

**The four AWS accounts.** QL-Prod, QL-Dev, Braket Workloads and Quantum Learner - HQ have root emails on the dead domain. A root password reset by email is impossible for them until that changes. For each one, either:

- change its root email from the Delta Centric management account (the AWS Organizations console can update a member account's root user email); the new address must be one no other AWS account uses, so four are needed, for example `aws-prod@`, `aws-dev@`, `aws-braket@` and `aws-hq@quantumdev.io`, or aliases of one mailbox; or
- close the account from the management account if Learn will run in the QDEV account and nothing in it is still needed.

**Other logins.** Any outside service that signs in or recovers with a `quantumlearner.dev` address needs a new one: check the Stripe login, the Google Cloud project that holds the sign-in client, the password vault, and the domain registrar.
