// Offline tests: AWS clients, the clock and ids are stubbed.
// Run: cd lambda/feedback && npm ci && npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  KEEP_DAYS,
  MAX_COMMENT_CHARS,
  MAX_SUMMARY_BYTES,
  createDigestCore,
  createSubmitCore,
  readFeedback,
  summaryText,
} from "./feedback-core.mjs";

const questions = JSON.parse(readFileSync(new URL("./questions.json", import.meta.url), "utf8"));
const NOW = Date.parse("2027-01-04T14:00:00Z"); // a Monday

/** A table that understands the two commands the cores send. */
function table() {
  const items = [];
  return {
    items,
    async send(command) {
      const { input } = command;
      if (command.constructor.name === "PutItemCommand") {
        items.push(input.Item);
        return {};
      }
      const v = input.ExpressionAttributeValues;
      const hits = items
        .filter((i) => i.section.S === v[":section"].S && i.entry.S >= v[":from"].S && i.entry.S <= v[":to"].S)
        .sort((a, b) => (a.entry.S < b.entry.S ? -1 : 1));
      // One row a page, so paging is always exercised.
      const at = input.ExclusiveStartKey?.at ?? 0;
      return { Items: hits.slice(at, at + 1), LastEvaluatedKey: at + 1 < hits.length ? { at: at + 1 } : undefined };
    },
  };
}

let ids = 0;
const submitTo = (ddb, now = NOW) =>
  createSubmitCore({ ddb, tableName: "t", questions, now: () => now, newId: () => `id${(ids += 1)}` });
const post = (body) => ({
  body: JSON.stringify(body),
  headers: { "user-agent": "Firefox", "x-forwarded-for": "203.0.113.9" },
  requestContext: { http: { method: "POST", sourceIp: "203.0.113.9" } },
});
const good = {
  section: "02-hardware",
  locale: "en",
  answers: { "hardware-choosing": "cost" },
  comment: " Show an invoice. ",
};

test("stores the picks, the comment, the module, the language and the day, and nothing else", async () => {
  const ddb = table();
  const res = await submitTo(ddb)(post(good));
  assert.equal(res.statusCode, 202);
  const [item] = ddb.items;
  assert.deepEqual(Object.keys(item).sort(), ["answers", "comment", "deleteAfter", "entry", "locale", "section"]);
  assert.deepEqual(item.answers, { M: { "hardware-choosing": { S: "cost" } } });
  assert.equal(item.comment.S, "Show an invoice.");
  assert.match(item.entry.S, /^2027-01-04#id\d+$/, "the day, with no time");
  assert.equal(Number(item.deleteAfter.N), NOW / 1000 + KEEP_DAYS * 86_400);
  assert.doesNotMatch(JSON.stringify(item), /203\.0\.113|Firefox/);
});

test("every question and option on the site is accepted", () => {
  for (const [section, m] of Object.entries(questions)) {
    for (const q of m.questions) {
      for (const o of q.options) {
        const { feedback } = readFeedback({ section, answers: { [q.id]: o.id } }, questions);
        assert.deepEqual(feedback.answers, { [q.id]: o.id });
      }
    }
  }
});

test("an unknown question or option is dropped and the rest is kept", () => {
  const { feedback } = readFeedback(
    { ...good, answers: { "hardware-choosing": "nope", "linalg-notebook-time": "over", constructor: "x" }, extra: 1 },
    questions,
  );
  assert.deepEqual(feedback, { section: "02-hardware", locale: "en", answers: {}, comment: "Show an invoice." });
});

test("refuses what the form cannot send, and stores none of it", async () => {
  const ddb = table();
  const submit = submitTo(ddb);
  const refused = [
    [{ ...good, section: "99-nope" }, 400],
    [{ ...good, section: "constructor" }, 400],
    [{ ...good, section: undefined }, 400],
    [{ section: "02-hardware", answers: {}, comment: "  " }, 400],
    [{ section: "02-hardware", answers: null, comment: 7 }, 400],
    [{ ...good, comment: "x".repeat(MAX_COMMENT_CHARS + 1) }, 400],
    [{ ...good, comment: "x".repeat(20_000) }, 413],
    [[good], 400],
    [null, 400],
  ];
  for (const [body, status] of refused) assert.equal((await submit(post(body))).statusCode, status, JSON.stringify(body)?.slice(0, 80));
  assert.equal((await submit({ body: "{" })).statusCode, 400);
  assert.equal((await submit({})).statusCode, 400);
  assert.equal(ddb.items.length, 0);
});

test("a full comment in 3-byte characters still fits", async () => {
  const ddb = table();
  const res = await submitTo(ddb)(post({ ...good, comment: "⟩".repeat(MAX_COMMENT_CHARS) }));
  assert.equal(res.statusCode, 202);
});

test("a base64 body is read", async () => {
  const ddb = table();
  const res = await submitTo(ddb)({ isBase64Encoded: true, body: Buffer.from(JSON.stringify(good)).toString("base64") });
  assert.equal(res.statusCode, 202);
});

test("a storage failure is thrown, so the form says it was not sent and the alarm fires", async () => {
  const broken = { send: async () => { throw new Error("down"); } };
  await assert.rejects(submitTo(broken)(post(good)), /down/);
});

const digestOf = (ddb, sent, logs = []) =>
  createDigestCore({
    ddb,
    sns: { send: async (c) => sent.push(c.input) },
    tableName: "t",
    topicArn: "arn:topic",
    questions,
    now: () => NOW,
    log: (line) => logs.push(line),
  });

test("the weekly summary counts the last 7 whole days and quotes the comments", async () => {
  const ddb = table();
  const day = (d) => Date.parse(`${d}T09:00:00Z`);
  await submitTo(ddb, day("2026-12-27"))(post({ ...good, comment: "too old" }));
  await submitTo(ddb, day("2026-12-28"))(post(good));
  await submitTo(ddb, day("2027-01-03"))(post({ ...good, comment: "Two\n\nlines" }));
  await submitTo(ddb, day("2027-01-03"))(post({ ...good, answers: { "hardware-choosing": "noise" }, comment: "" }));
  await submitTo(ddb, day("2027-01-04"))(post({ ...good, comment: "today, for next week" }));

  const sent = [];
  const logs = [];
  const result = await digestOf(ddb, sent, logs)({});
  assert.deepEqual(result, { from: "2026-12-28", to: "2027-01-03", total: 3, sent: true });
  const [{ TopicArn, Subject, Message }] = sent;
  assert.equal(TopicArn, "arn:topic");
  assert.equal(Subject, "Learn feedback: 3 from 2026-12-28 to 2027-01-03");
  assert.ok(Subject.length < 100, "SNS refuses a longer subject");
  assert.match(Message, /Responses: 3, on 1 of 8 modules/);
  assert.match(Message, / {2}2 {2}Estimating the bill\n {2}1 {2}Judging how much noise/, "most picked first");
  assert.match(Message, /What to do with it: Add a worked choice/);
  assert.match(Message, /2027-01-03: Two \/ lines/);
  assert.doesNotMatch(Message, /too old|today, for next week/);
  assert.doesNotMatch(logs.join(), /lines|invoice/, "a comment never reaches the logs");
});

test("a week with no feedback sends no email", async () => {
  const sent = [];
  assert.equal((await digestOf(table(), sent)()).sent, false);
  assert.equal(sent.length, 0);
});

test("a longer window can be asked for by hand, within the 12 months kept", async () => {
  const digest = digestOf(table(), []);
  assert.equal((await digest({ days: 30 })).from, "2026-12-05");
  for (const days of [0, 366, 1.5, "7"]) await assert.rejects(digest({ days }), /days must be/);
});

test("a summary stays under the email limit and says how many comments it left out", () => {
  const rows = Array.from({ length: 200 }, () => ({ day: "2027-01-03", answers: {}, comment: "x".repeat(2000) }));
  const { text } = summaryText({ from: "a", to: "b", modules: [{ ...questions["02-hardware"], rows }] });
  assert.ok(Buffer.byteLength(text, "utf8") < MAX_SUMMARY_BYTES + 200);
  const left = Number(text.match(/email is full: (\d+)/)[1]);
  assert.equal(text.match(/2027-01-03: x/g).length + left, 200);
});
