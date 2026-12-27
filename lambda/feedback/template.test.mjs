// What template.yaml has to keep: a throttle on the public route, the smallest
// permissions, the 12-month expiry the privacy page promises, and a person on
// the other end of the topic. Read as text, because CloudFormation's tags need
// a parser this package does not have.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const template = readFileSync(new URL("./template.yaml", import.meta.url), "utf8");
const resources = template.slice(template.indexOf("\nResources:"), template.indexOf("\nOutputs:"));
const block = (id) => {
  const start = resources.indexOf(`\n  ${id}:\n`);
  assert.notEqual(start, -1, `${id} is missing`);
  const rest = resources.slice(start + 1);
  const end = rest.slice(1).search(/\n  \S/);
  return end === -1 ? rest : rest.slice(0, end + 1);
};

test("the public route is throttled and open to the site alone", () => {
  const api = block("FeedbackApi");
  assert.match(api, /ThrottlingRateLimit: 2\b/);
  assert.match(api, /ThrottlingBurstLimit: 10\b/);
  assert.match(api, /AllowOrigins:\s+- !Ref SiteOrigin\s+AllowMethods/);
});

test("rows expire on the attribute the submit core writes", () => {
  assert.match(block("FeedbackTable"), /AttributeName: deleteAfter\s+Enabled: true/);
  assert.match(readFileSync(new URL("./feedback-core.mjs", import.meta.url), "utf8"), /deleteAfter: \{ N:/);
});

test("each function can do its one job and nothing else", () => {
  const actions = (id) => [...block(id).matchAll(/Action: (\S+)/g)].map((m) => m[1]);
  assert.deepEqual(actions("SubmitFunction"), ["dynamodb:PutItem"]);
  assert.deepEqual(actions("DigestFunction"), ["dynamodb:Query", "sns:Publish"]);
});

test("the summary and every alarm reach the reader's inbox", () => {
  assert.match(block("ReaderTopic"), /Protocol: email\s+Endpoint: !Ref ReaderEmail/);
  for (const id of ["SubmitErrorsAlarm", "DigestErrorsAlarm", "FloodAlarm"]) {
    assert.match(block(id), /AlarmActions: \[!Ref ReaderTopic\]/);
    assert.match(block(id), /TreatMissingData: notBreaching/);
  }
});
