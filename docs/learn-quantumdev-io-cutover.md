# Moving Quantum Learner to learn.quantumdev.io

Status: code prepared 2026-12-06. Nothing in AWS has been changed. The session
that prepared this had no AWS credentials and could not reach any deployed
site, so every statement below about deployed state is a thing to check.

Quantum Learner becomes the Learn product of QDEV. Its canonical address is
`https://learn.quantumdev.io`. The `.dev` domains (`quantumenv.dev`,
`quantumlearner.dev`) were retired on 2026-10-31 according to the qdev-home
repository's PRODUCT.md.

## What the code change does

- `web/src/lib/site.ts` `SITE_URL`, which feeds canonical links, the sitemap,
  robots and social cards.
- The `SiteOrigin` / `SiteUrl` parameter defaults of the tutor, sync, qpu,
  stripe and review-email stacks, and of `infra/workspace/cognito.yaml`.
- The analytics stack's `SiteHost` and `AmplifyDomain` defaults, and
  `SITE_HOST` in `lambda/analytics/classify.mjs`.

A template default changes nothing until its stack is deployed.

## Do not merge before step 3

Amplify deploys the web app from `main`. Once merged, every page declares
`learn.quantumdev.io` as its canonical address. Merge when that name resolves.

## Steps, in order

Pass `--profile` on every command. Resolve account ids by name at run time.

### 1. Find out what is deployed

```sh
aws amplify list-apps --profile ql-prod --region us-east-2 \
  --query 'apps[].{id:appId,name:name,domain:defaultDomain}'
aws amplify list-domain-associations --app-id <appId> --profile ql-prod --region us-east-2 \
  --query 'domainAssociations[].{domain:domainName,status:domainStatus,subs:subDomains[].subDomainSetting.prefix}'
aws cloudformation list-stacks --profile ql-prod --region us-east-2 \
  --stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE --query 'StackSummaries[].StackName'
```

If the app is gone from QL-Prod, stop here: it needs a fresh deployment and
the steps below need the new account's profile.

### 2. Attach the name

`quantumdev.io`'s zone belongs to the `qdev-dns-quantumdev-io` stack, whose
template is in neither repository. Find which account holds it first.

```sh
aws amplify create-domain-association --app-id <appId> --domain-name quantumdev.io \
  --sub-domain-settings prefix=learn,branchName=main --profile ql-prod --region us-east-2
aws amplify get-domain-association --app-id <appId> --domain-name quantumdev.io \
  --profile ql-prod --region us-east-2 \
  --query 'domainAssociation.{status:domainStatus,cert:certificateVerificationDNSRecord,subs:subDomains}'
```

Write the two records it returns (the certificate validation CNAME and
`learn.quantumdev.io CNAME <cloudfront target>`) into the `quantumdev.io`
zone. If quantumdev.io is itself an Amplify app with that domain associated
in another account, the association must be created so the two coexist: each
account proves ownership with its own certificate. Wait for `AVAILABLE`.

### 3. Verify, then merge

```sh
curl -sI https://learn.quantumdev.io/ | head -5
curl -sI https://learn.quantumdev.io/never-requested-$RANDOM | grep -i x-cache   # expect Miss
```

Merge the pull request once both answer.

### 4. Sign-in

This step is for the current Quantum Learner user pool. The decision of
2026-12-06 is that learners will sign in with their QDEV account; that
migration is separate work, and until it lands the current pool must accept
the new origin.

- Add `https://learn.quantumdev.io/auth/callback` to the callback and logout
  URLs of the live app client, alongside the existing entries. Do this on the
  client directly. Do not deploy `cognito.yaml` with a new `SiteUrl` to do it:
  the template declares one URL and would remove the others.
- Add the same redirect URI to the Google OAuth client.
- Sign in once for real with email and once with Google.

### 5. Backends

Each stack's CORS allows one origin. Deploy `quantum-tutor`, `quantum-sync`,
`quantum-qpu-submit`, `quantum-stripe`, `quantum-review-email` and
`quantum-analytics` with the new origin (see each `lambda/*/README.md`), and
check one request from the new site reaches each. For analytics, `SiteHost`
and `AmplifyDomain` move together; a stale `SiteHost` reports zero visitors
without raising an alarm.

### 6. Announce and link

- Add a changelog entry in `web/src/lib/changelog.ts` and its twin in
  `changelog-es.ts`, dated the day the site answered on the new name.
- In qdev-home: the home page lists Learn as coming soon and PRODUCT.md
  names `learner.quantumdev.io`. Both need `learn.quantumdev.io`.
- Stripe: before the storefront opens, the live webhook endpoint and Checkout
  return URLs must name the new origin.

## Open risk to check today

`quantumlearner.dev` carried the MX for the root email of four AWS accounts
(`hq@`, `braket@`, `aws-prod@`, `aws-dev@`), which is also how those accounts
are recovered. If that domain was retired, confirm each account's root email
still receives mail, or change it, before anything else. Every `AlertEmail`
default that names `hq@quantumlearner.dev` is in the same position.
