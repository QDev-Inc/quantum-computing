/**
 * Guardrail tests for template.yaml's notification path. The tutor streams its
 * answer inside a committed HTTP 200, so a model failure raises neither the
 * HTTP status nor the Lambda Errors metric — the ONLY trace is the handler's
 * console.error(JSON.stringify({ tutorError: true, ... })) line. The template
 * must keep: a metric filter whose pattern literally matches that emission, an
 * alarm on the resulting metric, the (formerly console-managed) high-invocations
 * alarm, and a human (email) subscriber on the alerts topic.
 *
 * The template uses CloudFormation intrinsics (!Ref, !Sub), which no plain YAML
 * parser loads without custom tags, so these tests slice the file structurally
 * (see cfn-slice.mjs) instead of adding a YAML dependency.
 * Run: `cd lambda/tutor && npm ci && npm test` (node --test).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { loadTemplate, section, blocks } from "./cfn-slice.mjs";

const { text: template, body, typeOf, ofType } = loadTemplate("template.yaml", import.meta.url);
const source = (file) => readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
/** Everything that runs for a request: the alarms match lines logged in these. */
const handlerSource = ["index.mjs", "tutor-handler.mjs", "tutor-store.mjs", "tutor-billing.mjs"].map(source).join("\n");

test("the tutorError metric filter exists and matches the handler's exact emission", () => {
  const filter = ofType("AWS::Logs::MetricFilter").find((id) => body(id).includes("TutorError"));
  assert.ok(filter, "no metric filter producing TutorError");
  const b = body(filter);
  // Attached to the explicitly declared tutor log group, not an implicit one.
  assert.match(b, /LogGroupName: !Ref TutorLogGroup/);
  assert.match(b, /MetricNamespace: QuantumTutor/);
  const phrase = b.match(/FilterPattern: '"([^"]+)"'/)?.[1];
  assert.ok(phrase, "FilterPattern must be a quoted literal term");
  // A JSON selector ({ $.tutorError IS TRUE }) would NEVER fire: the function
  // logs in Lambda's default text format, whose timestamp/request-id prefix
  // makes the event invalid JSON. The pattern must stay a literal term.
  assert.ok(!phrase.startsWith("{"), "FilterPattern must not be a JSON selector");
  assert.match(
    source("tutor-handler.mjs"),
    /console\.error\(JSON\.stringify\(\{ tutorError: true/,
    "tutor-handler.mjs must keep the structured tutorError emission the filter is built on",
  );
});

test("every metric filter matches a term the code really logs, and has an alarm", () => {
  const filters = ofType("AWS::Logs::MetricFilter");
  assert.ok(filters.length >= 8, `found ${filters}`);
  const alarms = ofType("AWS::CloudWatch::Alarm").map(body).join("\n");
  for (const id of filters) {
    const phrase = body(id).match(/FilterPattern: '"([^"]+)"'/)?.[1];
    assert.ok(phrase && handlerSource.includes(phrase), `${id}: nothing logs "${phrase}"`);
    const metric = body(id).match(/MetricName: (\w+)/)[1];
    assert.match(alarms, new RegExp(`MetricName: ${metric}\\b`), `${id}: no alarm on ${metric}`);
  }
});

test("a request ends before the function is stopped, and a hold is only given back after that", async () => {
  const { REQUEST_DEADLINE_MS, HEARTBEAT_MS } = await import("./tutor-handler.mjs");
  const { HOLD_STALE_MS } = await import("./tutor-store.mjs");
  const timeout = Number(body("TutorFunction").match(/^\s+Timeout: (\d+)$/m)[1]) * 1000;
  // Time to settle: two writes, each with three attempts of up to four seconds.
  assert.ok(timeout - REQUEST_DEADLINE_MS >= 25_000, "no time left to settle");
  assert.ok(HOLD_STALE_MS >= timeout + 30_000, "a sweep could give back a question still being answered");
  // The edge drops an origin that stays silent for its read timeout.
  const silence = Number(source("edge.yaml").match(/OriginReadTimeout: (\d+)/)[1]) * 1000;
  assert.ok(HEARTBEAT_MS * 2 < silence, "one lost heartbeat would drop the connection");
});

test("free questions have a daily limit for the whole site, and reaching it alarms", () => {
  const p = (blocks(section(template, "Parameters")).TrialDailyLimit ?? []).join("\n");
  assert.match(p, /Type: Number/);
  assert.match(p, /MinValue: 0/);
  assert.match(p, /Default: [1-9]\d{0,2}$/m, "the default must be a real, modest limit");
  assert.match(body("TutorFunction"), /TRIAL_DAILY_LIMIT: !Ref TrialDailyLimit/);
  assert.match(body("TutorTrialLimitAlarm"), /MetricName: TutorTrialDailyLimit/);
});

test("the package ships every module the handler imports", () => {
  const { files } = JSON.parse(source("package.json"));
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, next] of source(file).matchAll(/from "\.\/([\w-]+\.mjs)"/g)) visit(next);
  };
  visit("index.mjs");
  assert.ok(seen.size >= 5);
  // `sam build` packages with npm pack: a module left out is missing at run time.
  for (const file of [...seen, "corpus.json"]) assert.ok(files.includes(file), `${file} is not in package.json files`);
});

test("the tutorError alarm turns the metric into a notification", () => {
  const b = body("TutorErrorAlarm");
  assert.ok(b, "TutorErrorAlarm missing");
  assert.match(b, /Namespace: QuantumTutor/);
  assert.match(b, /MetricName: TutorError/);
  assert.match(b, /Statistic: Sum/);
  assert.match(b, /Threshold: 0\b/);
  assert.match(b, /ComparisonOperator: GreaterThanThreshold/);
  assert.match(b, /TreatMissingData: notBreaching/, "no-traffic must not page");
  assert.match(b, /AlarmActions: \[!Ref AlertsTopic\]/);
});

test("the high-invocations alarm is stack-managed with the console alarm's exact shape", () => {
  const b = body("HighInvocationsAlarm");
  assert.ok(b, "HighInvocationsAlarm missing");
  assert.match(b, /Namespace: AWS\/Lambda/);
  assert.match(b, /MetricName: Invocations/);
  assert.match(b, /Value: !Ref TutorFunction/);
  assert.match(b, /Statistic: Sum/);
  assert.match(b, /Period: 3600/);
  assert.match(b, /Threshold: 500\b/);
  assert.match(b, /ComparisonOperator: GreaterThanThreshold/);
  assert.match(b, /TreatMissingData: notBreaching/);
  assert.match(b, /AlarmActions: \[!Ref AlertsTopic\]/);
  // PutMetricAlarm upserts by name: reusing the console alarm's name would
  // either fail stack creation or silently seize (then delete on rollback) a
  // resource the stack did not create. The name must stay distinct.
  const name = b.match(/^\s+AlarmName:\s+(\S+)/m)?.[1];
  assert.ok(name, "HighInvocationsAlarm must pin an explicit AlarmName");
  assert.notEqual(name, "quantum-tutor-high-invocations", "must not collide with the console alarm");
});

test("the alerts topic reaches a human by email and avoids the console topic's name", () => {
  assert.equal(typeOf("AlertsTopic"), "AWS::SNS::Topic", "AlertsTopic missing or wrong type");
  const b = body("AlertsTopic");
  assert.match(b, /Protocol: email/, "AlertsTopic: no email subscription");
  assert.match(b, /Endpoint: !Ref AlertEmail/, "AlertsTopic: email must come from AlertEmail");
  // SNS CreateTopic is idempotent by name: reusing the hand-created
  // quantum-tutor-alerts name would silently claim (and later delete) it.
  const name = b.match(/^\s+TopicName:\s+(\S+)/m)?.[1];
  assert.ok(name, "AlertsTopic must pin an explicit TopicName");
  assert.notEqual(name, "quantum-tutor-alerts", "must not collide with the console-created topic");
});

test("the Function URL defaults to AWS_IAM, so a cutover cannot leave it public", () => {
  // README step 1 of the blue-green cutover deploys with FunctionUrlAuthType=NONE
  // and relies on a human remembering step 5 to flip it back. If the DEFAULT ever
  // becomes NONE, a later plain `sam deploy` silently re-opens the raw Function
  // URL to unsigned public POSTs, bypassing CloudFront, the WAF rate limit and
  // every edge control — while still returning 200 to everyone.
  const params = blocks(section(template, "Parameters"));
  const p = (params.FunctionUrlAuthType ?? []).join("\n");
  assert.ok(p, "FunctionUrlAuthType parameter missing");
  assert.match(p, /Default:\s*AWS_IAM/, "FunctionUrlAuthType must DEFAULT to AWS_IAM");
});

test("CORS allows the body-hash header the client actually sends", () => {
  // POST through OAC requires x-amz-content-sha256 on every request. Dropping it
  // from AllowHeaders breaks the browser preflight and 403s every live request,
  // with nothing else in the stack to signal why.
  const fn = ofType("AWS::Serverless::Function").map((id) => body(id)).join("\n");
  assert.match(fn, /x-amz-content-sha256/, "AllowHeaders must permit the body-hash header");
  // Pinned against the header the client sends, the same drift-proofing the
  // tutorError filter does against index.mjs.
  const clientPath = new URL("../../web/src/lib/tutor-client.ts", import.meta.url);
  assert.ok(existsSync(clientPath), `tutor client moved from ${clientPath.pathname} — repoint this assertion`);
  assert.ok(
    readFileSync(clientPath, "utf8").includes("x-amz-content-sha256"),
    "tutor-client.ts no longer sends x-amz-content-sha256 — the CORS allowance is now dead config",
  );
});

test("every alarm in the template notifies the alerts topic", () => {
  const alarms = ofType("AWS::CloudWatch::Alarm");
  assert.ok(alarms.length >= 2, `expected the tutorError and high-invocations alarms, found: ${alarms}`);
  for (const alarm of alarms) {
    assert.match(body(alarm), /AlarmActions: \[!Ref AlertsTopic\]/, `${alarm}: must notify the alerts topic`);
  }
});

test("the tutor log group keeps its LITERAL name (import-compatibility)", () => {
  const b = body("TutorLogGroup");
  assert.ok(b, "TutorLogGroup resource must exist");
  // The group was adopted via CloudFormation resource IMPORT, which stores the
  // literal physical name. A raw !Sub expression here is flagged as a
  // LogGroupName CHANGE (RequiresRecreation: Always) on every subsequent
  // deploy, planning a replacement that fails on the existing name. The
  // function name is pinned (FunctionName: quantum-tutor), so the literal can
  // never drift from the resolved expression.
  assert.match(b, /LogGroupName: \/aws\/lambda\/quantum-tutor$/m, "LogGroupName must be the literal string");
  assert.ok(!/LogGroupName: !Sub/.test(b), "LogGroupName must NOT be a !Sub expression (breaks post-import deploys)");
  assert.match(b, /DeletionPolicy: Retain/, "imported resources require a DeletionPolicy");
});

// ---- credit metering + model roster (the paid tutor) -------------------------

test("the pool and client must be named on every deploy; the table and factor default to off", () => {
  const params = blocks(section(template, "Parameters"));
  for (const name of ["UserPoolId", "UserPoolClientId"]) {
    const p = params[name].join("\n");
    // With a wrong default the stack deploys cleanly and refuses every member.
    assert.doesNotMatch(p, /Default:/, `${name} must have no default`);
    assert.match(p, /AllowedPattern: "\^.+\$"/, `${name}: an empty or malformed value must fail the deploy`);
  }
  assert.match(params.WalletTableName.join("\n"), /^\s+Default: ""$/m);
  const conditions = section(template, "Conditions").join("\n");
  assert.match(conditions, /HasWalletTable: !Not \[!Equals \[!Ref WalletTableName, ""\]\]/);
  const fn = body("TutorFunction");
  assert.match(fn, /WALLET_TABLE: !If \[HasWalletTable, !Ref WalletTableName, !Ref AWS::NoValue\]/);
  assert.match(fn, /USER_POOL_ID: !Ref UserPoolId$/m);
  assert.match(fn, /USER_POOL_CLIENT_ID: !Ref UserPoolClientId$/m);
});

test("the wallet grant is one table, two actions and the tutor's own kinds of row", () => {
  const fn = body("TutorFunction");
  assert.match(fn, /table\/\$\{WalletTableName\}/, "wallet ARN grant missing");
  assert.deepEqual([...new Set(fn.match(/dynamodb:[A-Z]\w+/g))].sort(), [
    "dynamodb:GetItem",
    "dynamodb:LeadingKeys",
    "dynamodb:UpdateItem",
  ]);
  // Every prefix the store writes, and nothing of Stripe's.
  const granted = JSON.parse(fn.match(/dynamodb:LeadingKeys: (\[.*\])/)[1]).sort();
  const written = [...source("tutor-store.mjs").matchAll(/S: `([A-Z]+#)\$\{/g)].map((m) => `${m[1]}*`);
  assert.deepEqual(granted, [...new Set(written)].sort());
});

test("the provider credential is readable, and scoped to one secret", () => {
  // The tutor calls Anthropic directly, so the only AWS grant it needs for a model
  // call is the one that reads its API key.
  const fn = body("TutorFunction");
  assert.match(fn, /secretsmanager:GetSecretValue/, "the handler cannot read its API key");
  assert.ok(!/bedrock:/.test(fn), "a Bedrock grant survived a migration that removed every Bedrock call");
});

test("the secret grant cannot reach the Stripe key", () => {
  // quantum-stripe's LIVE Stripe secret key sits in the same account. A
  // Resource "*" here — or a prefix wildcard — would let a compromised tutor
  // read it. The ARN is pinned to ${SecretId} plus exactly the six characters
  // Secrets Manager appends, so it matches one secret and no sibling.
  const fn = body("TutorFunction");
  const arn = fn.match(/arn:aws:secretsmanager:[^\n"]*/)?.[0];
  assert.ok(arn, "no Secrets Manager resource ARN found");
  assert.ok(arn.includes("${SecretId}-??????"), `grant is not pinned to one secret: ${arn}`);
  assert.ok(!arn.includes("*"), `wildcard in the secret ARN would widen the grant: ${arn}`);
});

test("CORS allows the auth header the metered client sends", () => {
  // The Cognito token rides x-tutor-auth because Authorization belongs to the
  // CloudFront OAC SigV4 signature. Without this allow-header the preflight
  // fails and every request dies in the browser.
  assert.match(body("TutorFunction"), /- x-tutor-auth/);
});

test("the rate factor rides deployed configuration, and its default is metering OFF", () => {
  // Rule 6: the value that turns provider cost into a charged price lives in
  // Secrets Manager, resolved AT DEPLOY TIME by CloudFormation — it never
  // passes through a CLI argument, a samconfig, or this repository. The empty
  // default keeps the env var ABSENT (AWS::NoValue), which the handler treats
  // as switched off: every request is refused.
  const params = blocks(section(template, "Parameters"));
  const p = (params.RateCardSecret ?? []).join("\n");
  assert.ok(p, "RateCardSecret parameter missing");
  // Default must be EXACTLY the empty string. A Default carrying a real value
  // would satisfy the handler-wiring guard while publishing the spread.
  assert.match(p, /^\s+Default:\s*""\s*$/m, 'RateCardSecret must default to ""');

  const conditions = section(template, "Conditions").join("\n");
  assert.match(conditions, /HasRateCard: !Not \[!Equals \[!Ref RateCardSecret, ""\]\]/);

  const fn = body("TutorFunction");
  assert.match(
    fn,
    /RATE_CARD: !If\s*\[HasRateCard, !Sub "\{\{resolve:secretsmanager:\$\{RateCardSecret\}:SecretString:factor\}\}", !Ref AWS::NoValue\]/,
    "RATE_CARD must resolve from the named secret's `factor` key, or vanish entirely"
  );
  // Deploy-time resolution runs with the DEPLOYER's credentials, not the
  // function role — the execution role must NOT gain a grant on this secret.
  const arns = fn.match(/arn:aws:secretsmanager:[^\n"]*/g) ?? [];
  for (const arn of arns) {
    assert.ok(!arn.includes("RateCardSecret"), `the function role must not read the rate secret: ${arn}`);
  }
});

test("a reserve with no matching settle is alarmable — filters + the difference alarm", () => {
  // The member's next request gives a stranded hold back, but only when there is
  // one. These count both log lines and alarm when an hour ends with more holds
  // than settles: a process died in between.
  for (const [id, phrase, metric] of [
    ["TutorReserveMetricFilter", "tutorReserve", "TutorReserve"],
    ["TutorSettleMetricFilter", "tutorSettle", "TutorSettle"],
  ]) {
    const b = body(id);
    assert.ok(b, `${id} missing`);
    assert.match(b, /LogGroupName: !Ref TutorLogGroup/);
    assert.match(b, new RegExp(`FilterPattern: '"${phrase}"'`), `${id}: literal-term pattern`);
    assert.match(b, new RegExp(`MetricName: ${metric}\\b`));
    assert.match(b, /MetricNamespace: QuantumTutor/);
  }
  const a = body("TutorOrphanReserveAlarm");
  assert.ok(a, "TutorOrphanReserveAlarm missing");
  // Metric math over hour buckets; FILL so a missing settle series cannot
  // turn a real orphan into "insufficient data" under notBreaching.
  assert.match(a, /Expression: "FILL\(reserves, ?0\) - FILL\(settles, ?0\)"/);
  assert.match(a, /Period: 3600/);
  assert.match(a, /Threshold: 0\b/);
  assert.match(a, /ComparisonOperator: GreaterThanThreshold/);
  assert.match(a, /TreatMissingData: notBreaching/);
  assert.match(a, /AlarmActions: \[!Ref AlertsTopic\]/);
});

test("a wallet deployed without a usable rate card is alarmable, not just greppable", () => {
  // The handler logs RATE_CARD_INVALID once per cold start; without a filter
  // that promise of "alarmable" is only a grep. The pattern is the shared
  // phrase inside the pinned constant, so the assertion below ties it to code.
  const b = body("TutorRateCardMetricFilter");
  assert.ok(b, "TutorRateCardMetricFilter missing");
  assert.match(b, /LogGroupName: !Ref TutorLogGroup/);
  const phrase = b.match(/FilterPattern: '"([^"]+)"'/)?.[1];
  assert.equal(phrase, "rate card missing or invalid");
  const a = body("TutorRateCardAlarm");
  assert.ok(a, "TutorRateCardAlarm missing");
  assert.match(a, /TreatMissingData: notBreaching/);
  assert.match(a, /AlarmActions: \[!Ref AlertsTopic\]/);
});

test("a failed refund is alarmable — money owed a learner is never just a grep", () => {
  const b = body("TutorRefundFailureMetricFilter");
  assert.ok(b, "TutorRefundFailureMetricFilter missing");
  assert.match(b, /LogGroupName: !Ref TutorLogGroup/);
  assert.equal(b.match(/FilterPattern: '"([^"]+)"'/)?.[1], "tutorRefundFailed");
  const a = body("TutorRefundFailureAlarm");
  assert.ok(a, "TutorRefundFailureAlarm missing");
  assert.match(a, /TreatMissingData: notBreaching/);
  assert.match(a, /AlarmActions: \[!Ref AlertsTopic\]/);
});

test("the orphan-reserve alarm has a wide-window backstop for what hour buckets miss", () => {
  // The hourly alarm compares line COUNTS, so a real orphan in hour H is
  // masked by an unrelated settle landing in H from a reserve taken in H-1 —
  // and a boundary-split pair can false-fire. A day-wide window makes the
  // splits cancel and the real orphans accumulate past cancellation.
  const a = body("TutorOrphanReserveDailyAlarm");
  assert.ok(a, "TutorOrphanReserveDailyAlarm missing");
  assert.match(a, /Expression: "FILL\(reserves, ?0\) - FILL\(settles, ?0\)"/);
  assert.match(a, /Period: 86400/);
  assert.match(a, /TreatMissingData: notBreaching/);
  assert.match(a, /AlarmActions: \[!Ref AlertsTopic\]/);
});
