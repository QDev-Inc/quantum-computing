# quantum-tutor

"Ask the margin", the lesson tutor. A member on a lesson page asks a question, and a
Claude model answers from that lesson's text, a few words at a time. An answer is paid
for with the member's credits, or with one of the account's 10 free questions.

**Status on 2026-12-26: not deployed for learn.quantumdev.io.** The site shows no
tutor until the settings in step 9 exist. Start at [Runbook](#runbook).

## Layout

| File | What it holds |
| --- | --- |
| `index.mjs` | The settings, the AWS and Anthropic clients, and the exported `handler`. |
| `tutor-handler.mjs` | One request: who is asking, what they may ask, hold, stream, settle. |
| `tutor-store.mjs` | Every read and write of the wallet and free-question rows. The only file here that changes a balance. |
| `tutor-billing.mjs` | The plans' models, the free trial, prices per model, credits per answer. Also copied into the site. |
| `tutor-core.mjs` | The prompt, the text cleaning, the wire markers and the refusal codes. Also copied into the site. |
| `corpus.json` | The lesson text. Built, not in git. See [The corpus gate](#the-corpus-gate). |
| `template.yaml` | The function, its address, its log group and alarms. us-east-2. |
| `edge.yaml` | CloudFront and the request limit in front of it. us-east-1. |

`sam build` packages only the `files` list in `package.json`. `template.test.mjs`
checks it against what the handler imports. `npm run gen:tutor-core` in `web/` makes
the site's copies of the two shared files; the site's build and tests run it.

## Who may ask what

| Account | Models | Charged |
| --- | --- | --- |
| Not signed in | none | |
| No plan, no credits | Haiku, 10 answers, once ever | No |
| Plus | Haiku, Sonnet | Yes, Haiku too |
| Pro | Haiku, Sonnet, Opus, Fable | Yes, Haiku too |
| No plan, credits left | the Plus models (`MODELS_FOR_CREDITS_WITHOUT_A_PLAN`). When the credits do not cover a Haiku question, a free one if any is left | Yes |
| A debt after a refund or dispute | none until it is settled | |

`entitlement` in `tutor-billing.mjs` decides all of it. A member can have two questions
in progress at a time (`MAX_OPEN_QUESTIONS`); a third is refused as `rate_limited`.

## What a question costs, and when nothing is charged

1. Before the model is called, the most the answer could cost is held on the wallet.
   If the balance does not cover that, the question is refused, and the refusal says
   how many credits it needs. That is several times the usual price of a question,
   because the usual answer is far from the longest one.
2. When the answer ends, it is priced from the tokens Anthropic reports, and the rest
   of the hold goes back. The charge is never more than the hold.
3. A refusal, an error or an empty answer gives the whole hold back. An answer that
   reached its length limit is charged as usual and says it was cut short.
4. A member who closes the page or presses Stop still pays: the answer is finished,
   because Anthropic charges for it either way.
5. A request that arrives twice with one `requestId` is answered and charged once.
6. If the function dies between the hold and the end, the hold is on the wallet row
   with its time. The member's next request, or just opening the panel, gives back
   any hold older than three minutes. Nothing gives it back while they stay away.
   The orphan-reserve alarms say when it happens.

A free question works the same way, on a `TRIAL#<sub>` row with a count that cannot
pass 10. `TRIALDAY#<date>` counts the whole site's free questions for one UTC day; at
`TrialDailyLimit` the free questions stop for everybody until the next day. One person
can open many accounts, so that number is what limits spending nobody has paid for.
A failed question returns the member's count but not the day's, so one account may send
20 free questions a day, answered or not (`TRIAL_TRIES_PER_DAY`). Without that, one
account could use up the day for everybody with questions the model declines.

The wallet table deletes any row whose `expiresAt` has passed. No row the tutor writes
may carry that attribute, and a site test checks it.

## The HTTP contract

`POST` to the edge address with a JSON body. Two headers are required besides
`content-type`: `x-tutor-auth`, the member's Cognito ID token (CloudFront signs with
`Authorization`, so that one is taken), and `x-amz-content-sha256`, the SHA-256 of the
body in hexadecimal.

- `{"slug", "question", "model"?, "requestId"?}` streams text. HTTP 200 is sent before
  any work is done, so everything after it is in the text. Newlines may come first.
  A whole answer ends with `<<TUTOR-META>>` and JSON. A refusal is
  `<<TUTOR-STREAM-ERROR>>` and JSON with a `code` from `TUTOR_CODES`, and with
  `not_enough_credits` also `needed`, the credits the balance has to cover.
- `{"status": true}` answers JSON with the member's access, balance and models. It
  costs nothing.

`/agents` and `/llms.txt` on the site describe this in full while the tutor is on
(`web/src/lib/agent/tutor-api.ts`).

## Test

```bash
cd lambda/tutor && npm ci && npm test
```

Everything runs offline: DynamoDB is an in-memory stand-in, Anthropic is a stub, and
the sign-in tests sign tokens with keys they make themselves. One test is skipped
until `npm run build:corpus` has run. `sam validate --lint --region us-east-2` must
pass too.

## Runbook

**Founder** steps are done in a browser. **Operator** steps are commands, run from the
repository root unless they say otherwise. Steps 5 to 8 run twice: first against the
sandbox wallet and a site on your own machine, then for real.

### Before any of this

- **Sign-in works on learn.quantumdev.io** with QDEV accounts, and Learn has its own
  app client on that member pool.
- **The billing stack exists** (`lambda/stripe/README.md`, steps 1 to 5), in the same
  AWS account and region. It owns the wallet table. The store does not have to be open.

### 1. Founder: the Anthropic account

In the Claude Console, in the workspace that will pay for the tutor:

1. **Set a monthly spend limit** for the workspace. If everything else in this
   document fails, this is what stops the bill.
2. **Create an API key** used by nothing else, so it can be switched off alone.

### 2. Founder: two secrets in AWS

In Secrets Manager, us-east-2, in the account that will run the tutor: **Store a new
secret**, **Other type of secret**, **Plaintext**.

| Name | Content |
| --- | --- |
| `quantum-tutor` | `{"apiKey": "<the key from step 1>"}` |
| `quantum-rate-card` | `{"factor": "<the private rate factor>"}` |

The factor turns what a question costs QDEV into what the member pays. It is one number
for every surface that spends credits, and it never goes in this repository, a message
or a command line.

### 3. Operator: check the published prices

Compare `RATES` in `tutor-billing.mjs` with Anthropic's price page, whose address is
beside it. If a price changed, fix it and merge that first.

### 4. Operator: name the AWS account

`QL_AWS_PROFILE` names the AWS profile for the QDEV account that runs the tutor. It is
not `ql-prod`, which is retired for Learn, and the shell's own `AWS_PROFILE` is never
used. `--aws-account` is the account's name as its organization lists it, and the
script checks that the profile reaches it. Where the organization cannot be read,
export `QL_EXPECT_ACCOUNT=<12-digit id>` instead. That number never goes in this
repository.

### 5. Operator: deploy the function

```bash
cd lambda/tutor && npm ci && npm test
QL_AWS_PROFILE=<profile> npm run deploy -- --aws-account "<AWS account name>" \
  --stack-name quantum-tutor --region us-east-2 --capabilities CAPABILITY_IAM --resolve-s3 \
  --parameter-overrides \
    WalletTableName=quantum-stripe-sandbox-wallet \
    UserPoolId=<staging member pool id> \
    UserPoolClientId=<Learn's app client id on that pool> \
    RateCardSecret=quantum-rate-card \
    AllowedOrigin=http://localhost:3000
```

For real, use `WalletTableName=quantum-stripe-wallet` and the production pool and
client, and leave out `AllowedOrigin`: its default is `https://learn.quantumdev.io`.

- **Always `npm run deploy`, never `sam deploy`.** See [The corpus gate](#the-corpus-gate).
- **`UserPoolId` and `UserPoolClientId` have no default.** With the wrong ones the stack
  deploys and refuses every member as `sign_in`.
- **Without `WalletTableName` or `RateCardSecret` the tutor refuses everything** as
  `unavailable`. It never answers for free by accident.
- `TrialDailyLimit` is 200 free questions a day for the whole site. Raise or lower it
  here. `0` turns free questions off.
- If AWS refuses the function's reserved concurrency, pass `MaxConcurrency=0`.
- CloudFormation reads the rate factor when it updates the function. After changing the
  secret, deploy again, then compare the deployed functions with
  `node scripts/check-rate-parity.mjs`. It does not print the value.

**Founder, the same day:** open the confirmation email from AWS Notifications at the
`AlertEmail` address (default `info@quantumdev.io`) and confirm it. No alarm arrives
until then, and AWS deletes an unconfirmed subscription after 48 hours without saying so.

### 6. Operator: the edge

The function's own address refuses everybody except CloudFront. `edge.yaml` is that
CloudFront, with a limit on requests per address. It must be in us-east-1.

```bash
aws cloudformation deploy --region us-east-1 --profile "$QL_AWS_PROFILE" \
  --stack-name quantum-tutor-edge --template-file lambda/tutor/edge.yaml \
  --parameter-overrides \
    FunctionUrlDomain=<host of the TutorUrl output from step 5> \
    AllowedOrigin=<the same origin as in step 5>

QL_AWS_PROFILE=<profile> AWS_ACCOUNT_NAME="<AWS account name>" \
  DISTRIBUTION_ID=<DistributionId output> lambda/tutor/scripts/grant-oac.sh
```

`AllowedOrigin` must be the same in both stacks, or the browser cannot read the answer
"too many requests". The grant is needed once per distribution, and again if the
function is ever deleted and made anew. HTTP 403 from the edge address means the grant
is missing or the body hash is wrong, and the site says the tutor is unavailable. 429
with `"error":"rate_limited"` means the request limit; any other 429 is Lambda's own, for
no free concurrency.

### 7. Operator: try it without the site

```bash
URL=https://<DistributionDomainName>/
BODY='{"status":true}'
read -rs TOKEN    # an ID token, from a signed-in browser's storage. It lasts an hour.
curl -sN "$URL" -H 'content-type: application/json' -H "x-tutor-auth: $TOKEN" \
  -H "x-amz-content-sha256: $(printf %s "$BODY" | sha256sum | cut -d' ' -f1)" --data-raw "$BODY"
```

A new account answers `"access":"trial"` with `"trialLeft":10`. Then set `BODY` to
`{"slug":"01-foundations","question":"What does a Hadamard gate do?"}` and send it
again: an answer, then `<<TUTOR-META>>` with `"trialLeft":9`. Without the token header
the answer is the code `sign_in`.

### 8. Founder and operator: try it in the site

Run the site at `http://localhost:3000` with the staging sign-in settings, the sandbox
`BillingUrl`, `NEXT_PUBLIC_SALES_OPEN=1` and the two settings from step 9. In English
and in Spanish:

1. Signed out, open the tutor on a lesson. It asks you to sign in, and signing in comes
   back to the lesson.
2. As a new member, ask a question. The count goes from 10 to 9.
3. Buy Plus with the test card 4242 4242 4242 4242. The tutor offers Haiku and Sonnet,
   shows the balance, and the balance drops by what each answer says it cost.
4. Refund the purchase in the Stripe sandbox after spending some of it. The tutor says
   spending is paused.
5. In the function's logs, every `tutorReserve` has a `tutorSettle` with the same
   `requestId`.

Then **publish the right figures.** The "about N credits" on the pricing page and in
the panel are in `TUTOR_RATES` in `web/src/lib/pricing.ts`. They were set before the
rate factor existed and before Sonnet's price here was corrected. Ask at least 10
questions with each model on different lessons, and run `scripts/pricing/tutor-rates.mjs`
as its header says. It prints one figure per model and writes nothing. Put them in
`TUTOR_RATES` and merge that before the next step.

Now do steps 5, 6 and 7 again with the real values.

### 9. Founder: switch it on

In Amplify's environment variables add both, and redeploy:

| Setting | Value |
| --- | --- |
| `NEXT_PUBLIC_TUTOR_URL` | `https://<DistributionDomainName>/` |
| `NEXT_PUBLIC_TUTOR_METERED` | `1` |

The second one says the tutor spends credits. Together, and with sign-in configured,
they bring the panel and change what the home page, the pricing page and the files for
agents say about credits, and add to the privacy page what the tutor keeps about a member and
for how long. Read that page in the build before it is live. It says 30 days for the
logs, so change it if you deployed with another `LogRetentionInDays`. With only one of
them the site stays as it is now. The store cannot open without the tutor:
`NEXT_PUBLIC_SALES_OPEN=1` fails the build while `NEXT_PUBLIC_BILLING_URL`, either of
these two, or a sign-in setting is missing.

## Switching it off

| Problem | Do this | What keeps working |
| --- | --- | --- |
| Take the tutor off the site | **Founder:** remove `NEXT_PUBLIC_TUTOR_METERED` in Amplify and redeploy. If the store is open, remove `NEXT_PUBLIC_SALES_OPEN` too, or the build fails | Lessons, wallets, renewals, cancelling |
| Stop all model spending now | **Founder:** disable the API key in the Claude Console | The panel opens; every question fails and is not charged |
| Stop it from AWS, now | **Operator:** `aws lambda put-function-concurrency --function-name quantum-tutor --reserved-concurrent-executions 0 --region us-east-2 --profile "$QL_AWS_PROFILE"`. The next deploy undoes it | Lessons. The panel says the tutor is not available, or that it could not be reached when the browser is not allowed to read AWS's answer |
| Stop only the free questions | **Operator:** step 5 with `TrialDailyLimit=0`. The pricing page and the sign-in notice go on promising 10 free questions, so do this for hours, not weeks; for longer, take the tutor off the site | Members with a plan or credits. Everyone else reads that free questions are not available right now, and keeps the ones they had |
| A bad deploy | **Operator:** check out the last good commit and run step 5 with the same parameters | |

Members paid for credits that only the tutor uses. If it will be off for more than a
short time, close the store as well.

Deleting the stack leaves the log group, the two secrets and the wallet table.

## Alarms

All go to `AlertEmail`. Failures here happen inside an HTTP 200, so the function's own
error count shows none of them.

| Alarm | It means | Look at |
| --- | --- | --- |
| `quantum-tutor-errors` | Model calls are failing. Members are not charged | `tutorError` lines: a disabled key, the spend limit, an Anthropic outage |
| `quantum-tutor-corpus-missing` | The function has no lesson text and refuses every question | Deploy with `npm run deploy` |
| `quantum-tutor-rate-card-invalid` | No usable rate factor, so everything is refused | `RateCardSecret` and the secret's content |
| `quantum-tutor-usage-shape-unrecognized` | Anthropic's usage report changed, and answers are not being charged | `readUsage` in `tutor-billing.mjs`, today |
| `quantum-tutor-refund-failure` | A write after an answer failed. The hold returns at the member's next visit | The wallet table and the function's permissions |
| `quantum-tutor-orphan-reserve`, `-daily` | A question was held and never settled | `tutorReserve` lines with no `tutorSettle` or `tutorHoldReleased` for the same `requestId` |
| `quantum-tutor-trial-daily-limit` | The day's free questions are used up | How many different `sub` values the `tutorTrial` lines have. One account can add at most 20 to a day. Many accounts with a few each is ordinary interest; hundreds of new ones that each use all 10 is somebody farming |
| `quantum-tutor-high-invocations-stack` | More than 500 requests in an hour | The edge's request counts, then the logs |

The logs hold a member's id, the model, token counts and credits for 30 days
(`LogRetentionInDays`). They never hold a question or an answer.

## The corpus gate

**A bare `sam build` or `sam deploy` checks nothing.** The tutor answers only from
`corpus.json`, which is built from the lesson guides and is not in git. On 2026-08-29
someone typed the SAM commands by hand and shipped a corpus from before a guide was
corrected. For days the tutor told learners about sponsored hardware that no longer
existed. `npm run deploy` rebuilds the corpus and checks it first.

Nothing else could see it. `make drift` compares only `.mjs`/`.js` source bytes
(`scripts/drift/rules.mjs`), so it reported the stack clean; widening that filter
to `.json` would NOT have helped, because drift diffs the artifact against the
working tree and the working tree held the same stale file. The only correct
comparison is deployed-or-on-disk corpus vs a **fresh build from the GUIDEs**.

### What is guarded, and what is not

Read the scope column before trusting this table. Every guard below is real, but
**none of them sits on the `sam build && sam deploy` path** — the exact command
that caused the incident.

| Guard | Where | Catches | Scope |
| --- | --- | --- | --- |
| `npm run deploy` | `scripts/deploy.mjs` | Proves the AWS account, rebuilds the corpus and runs the preflight, then builds and deploys. | Only when you deploy with it. |
| `npm test` | `corpus-freshness.test.mjs` | A stale `corpus.json` in your working tree, offline, no credentials. Fails on the exact 2026-08-29 artifact. | Your machine, before you deploy. Not a deploy path. |
| CI | `.github/workflows/tutor-corpus.yml` | A GUIDE edit that never reached the corpus — rebuilds on a clean checkout and runs the real preflight. | Pull requests and `main`. Cannot see your working tree. |
| `node deploy-check.mjs` | manual / chained | Missing, empty, orphaned, stale or truncated sections; withdrawn sponsorship wording; Bedrock-prefixed roster model ids. | Only when something runs it. |

If any of them goes red, **fix the content source and rebuild**. Relaxing the
guard restores the failure it was written for.

> **THE 2026-08-29 BYPASS IS NOT CLOSED MECHANICALLY. The protection on that path
> is procedural — this paragraph — and nothing else.** `template.yaml` declares
> `CodeUri: ./` with no `BuildMethod`, so `sam build` is a plain zip of the
> `files` list in `package.json`; it executes no npm script and runs no gate. A
> hand-typed `sam build && sam deploy` still ships whatever `corpus.json` happens
> to be on disk, exactly as it did on 2026-08-29. This was re-tested on
> 2026-09-04 by planting the withdrawn sentence in `corpus.json` and running a
> bare `sam build`: it landed verbatim in `.aws-sam/build/TutorFunction/corpus.json`.
>
> **So: deploy this function with `npm run deploy`. There is no mechanism that will
> stop you if you do not.** Closing it for real means giving
> the function a `BuildMethod: makefile` whose build target runs `deploy-check.mjs`.
> That changes how the function is packaged, so it is not a thing to try for the
> first time on a deploy day. It is owed work.

The content bar is the one guard that is NOT about freshness. A GUIDE that
*reintroduces* the withdrawn sponsored-hardware promise rebuilds into a perfectly
fresh corpus, so the freshness comparison passes it. `WITHDRAWN_CLAIM_PATTERNS` in
`deploy-check.mjs` is the single definition of that bar; `corpus-freshness.test.mjs`
imports it rather than holding a second copy. It used to live only in the test,
which meant `npm run deploy` would have shipped the promise.

## What it costs to run

Anthropic bills the model use against the API key; it is not on the AWS bill. The AWS
side is a small amount of Lambda, CloudFront, WAF and logs, tagged
`Feature=ask-tutor`. What drives the model cost is in `docs/pricing-cost-basis.md`.

`probe-tokens.mjs` counts every lesson's prompt and says which models cache it. It
costs nothing. `probe-cache.mjs` asks real questions, which costs a little, and proves
that caching works. Run them after changing the prompt.
