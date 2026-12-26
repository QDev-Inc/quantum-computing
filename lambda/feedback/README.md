# quantum-feedback

Stores the feedback form at the foot of each lesson and emails a weekly summary
of it. **Not deployed.** The form stays hidden on the site until
`NEXT_PUBLIC_FEEDBACK_URL` is set, so merging this code changes nothing a
learner sees except two sentences on the privacy page.

## What it does

| Function | Runs | Does |
|---|---|---|
| `quantum-feedback-submit` | `POST /feedback`, public | Checks the answers against `questions.json` and stores one row |
| `quantum-feedback-digest` | Mondays, 14:00 UTC | Emails the last 7 whole days to `ReaderEmail`. A week with no feedback sends nothing |

The summary lists each question's answers, most picked first, then what to do
with the result, then every comment.

## What is stored

One row per form sent, in `quantum-module-feedback`: the module, the day, the
page's language, the answers picked and the comment. No name, account, address,
browser or time of day. A row is deleted about 12 months after its day.

The privacy page says exactly this (`privacyUi.storeFeedback` and
`privacyUi.retentionFeedback`, in both languages). Change the two together.

## Changing a question

1. Edit `web/src/lib/feedback/questions.ts`. Its header has the rules.
2. In `web/`, run `npm run gen:feedback`. It rewrites `questions.json` here.
3. Deploy this stack, then the site. In the other order, answers to a new
   question are dropped until the stack catches up; comments are always kept.

## Deploy

In the QDEV production account, us-east-2, where the site runs. Name the
profile; never rely on the shell's default.

```sh
cd lambda/feedback && npm ci && npm test && sam build
aws sts get-caller-identity --profile <QDEV production profile>   # check the account first
sam deploy --stack-name quantum-feedback --region us-east-2 \
  --profile <QDEV production profile> --capabilities CAPABILITY_IAM --resolve-s3
```

1. Confirm the subscription from the `info@quantumdev.io` inbox within 48 hours.
   Until then no summary and no alarm arrives.
2. In Amplify, set `NEXT_PUBLIC_FEEDBACK_URL` to the output `FeedbackUrl` and
   redeploy `main`.
3. Send one form from a lesson. Then run the summary by hand after midnight UTC,
   since it reads whole days:

```sh
aws lambda invoke --function-name quantum-feedback-digest --region us-east-2 \
  --profile <QDEV production profile> --payload '{"days":30}' \
  --cli-binary-format raw-in-base64-out /dev/stdout
```

To switch it off, delete `NEXT_PUBLIC_FEEDBACK_URL` and redeploy the site. The
table stays, even if the stack is deleted.

## Limits

The route takes no sign-in, so anyone can post to it. The API accepts 2 requests
a second and 16 KB each, and unknown answers are dropped, so a flood can only
fill the table with comments. `quantum-feedback-flood` emails after 500 in an
hour. Counts are what people sent, not one per person: someone can send twice.
