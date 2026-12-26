// quantum-feedback: stores what a learner sends from the foot of a lesson, and
// writes the weekly summary of it. Nothing here identifies a sender: no route
// takes a token, and the address and browser of a request are neither stored
// nor logged. The privacy page names every field of the stored row
// (privacyUi.storeFeedback); a new field needs its words there first.
//
// Both cores take their clients as arguments, so they run under node --test
// with no AWS.
import { PutItemCommand, QueryCommand } from "@aws-sdk/client-dynamodb";
import { PublishCommand } from "@aws-sdk/client-sns";

/** The form's textarea stops at the same length (web/src/lib/feedback/client.ts). */
export const MAX_COMMENT_CHARS = 2000;
/** Above the largest body the form can send; anything longer is not the form. */
export const MAX_BODY_BYTES = 16_384;
/** The privacy page says "about 12 months": TTL removes a row within days of this. */
export const KEEP_DAYS = 365;
/** SNS takes 256 KB. Comments past this are counted, and stay in the table. */
export const MAX_SUMMARY_BYTES = 200_000;

const DAY_MS = 86_400_000;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

const json = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/**
 * The stored part of a request body, or a reason to refuse it.
 *
 * A question or option this copy does not know is dropped and the rest is
 * kept: a page opened before a deploy can still hold last week's questions,
 * and its comment is worth having.
 */
export function readFeedback(body, questions) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { error: "body must be an object" };
  const module = Object.hasOwn(questions, body.section) ? questions[body.section] : null;
  if (!module) return { error: "unknown section" };

  const given = typeof body.answers === "object" && body.answers !== null ? body.answers : {};
  const answers = {};
  for (const q of module.questions) {
    const pick = Object.hasOwn(given, q.id) ? given[q.id] : undefined;
    if (q.options.some((o) => o.id === pick)) answers[q.id] = pick;
  }

  const comment = typeof body.comment === "string" ? body.comment.trim() : "";
  if (comment.length > MAX_COMMENT_CHARS) return { error: `comment is longer than ${MAX_COMMENT_CHARS} characters` };
  if (comment === "" && Object.keys(answers).length === 0) return { error: "nothing to store" };

  return { feedback: { section: body.section, locale: body.locale === "es" ? "es" : "en", answers, comment } };
}

export function createSubmitCore({ ddb, tableName, questions, now = Date.now, newId }) {
  return async function submit(event) {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : (event.body ?? "");
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) return json(413, { error: "body is too large" });
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json(400, { error: "invalid JSON body" });
    }
    const { feedback, error } = readFeedback(body, questions);
    if (error) return json(400, { error });

    const at = now();
    await ddb.send(
      new PutItemCommand({
        TableName: tableName,
        Item: {
          section: { S: feedback.section },
          // The day, never the time: on a quiet day a time could point at a person.
          entry: { S: `${dayOf(at)}#${newId()}` },
          locale: { S: feedback.locale },
          answers: { M: Object.fromEntries(Object.entries(feedback.answers).map(([q, o]) => [q, { S: o }])) },
          ...(feedback.comment ? { comment: { S: feedback.comment } } : {}),
          deleteAfter: { N: String(Math.floor(at / 1000) + KEEP_DAYS * 86_400) },
        },
      }),
    );
    return json(202, { stored: true });
  };
}

/** Every row of one module between two days, both included. */
async function rowsFor(ddb, tableName, section, from, to) {
  const rows = [];
  let start;
  do {
    const page = await ddb.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "#section = :section AND #entry BETWEEN :from AND :to",
        ExpressionAttributeNames: { "#section": "section", "#entry": "entry" },
        // "~" sorts after every character of an id, so the last day counts whole.
        ExpressionAttributeValues: { ":section": { S: section }, ":from": { S: from }, ":to": { S: `${to}#~` } },
        ExclusiveStartKey: start,
      }),
    );
    rows.push(...(page.Items ?? []));
    start = page.LastEvaluatedKey;
  } while (start);
  return rows.map((row) => ({
    day: row.entry.S.slice(0, 10),
    answers: Object.fromEntries(Object.entries(row.answers?.M ?? {}).map(([q, o]) => [q, o.S])),
    comment: row.comment?.S ?? "",
  }));
}

/** The summary as plain text. `modules` is [{ title, questions, rows }]. */
export function summaryText({ from, to, modules }) {
  const heard = modules.filter((m) => m.rows.length > 0);
  const total = heard.reduce((n, m) => n + m.rows.length, 0);
  const lines = [
    `Feedback on Learn's modules, ${from} to ${to}.`,
    `Responses: ${total}, on ${heard.length} of ${modules.length} modules.`,
    "Comments are quoted as learners wrote them.",
  ];
  let size = Buffer.byteLength(lines.join("\n"), "utf8");
  let left = 0;
  const add = (line) => {
    size += Buffer.byteLength(line, "utf8") + 1;
    lines.push(line);
  };
  for (const m of heard) {
    add("");
    add(`== ${m.title} (responses: ${m.rows.length})`);
    for (const q of m.questions) {
      const picks = m.rows.map((r) => r.answers[q.id]).filter(Boolean);
      if (picks.length === 0) continue;
      add("");
      add(q.text);
      const counted = q.options.map((o) => ({ text: o.text, n: picks.filter((p) => p === o.id).length }));
      for (const o of counted.sort((a, b) => b.n - a.n)) add(`  ${o.n}  ${o.text}`);
      add(`  What to do with it: ${q.improves}`);
    }
    const comments = m.rows.filter((r) => r.comment);
    if (comments.length > 0) {
      add("");
      add("Comments");
    }
    for (const c of comments) {
      const line = `  ${c.day}: ${c.comment.replace(/\s*\n\s*/g, " / ")}`;
      if (size + Buffer.byteLength(line, "utf8") > MAX_SUMMARY_BYTES) left += 1;
      else add(line);
    }
  }
  if (left > 0) lines.push("", `Comments not shown because this email is full: ${left}. They are in the table.`);
  return { text: lines.join("\n"), total };
}

/**
 * Emails the last 7 whole days, or `event.days` of them (1 to 365) when run by
 * hand. A week with no feedback sends nothing.
 */
export function createDigestCore({ ddb, sns, tableName, topicArn, questions, now = Date.now, log = console.log }) {
  return async function digest(event) {
    const days = event?.days ?? 7;
    if (!Number.isInteger(days) || days < 1 || days > KEEP_DAYS) {
      throw new Error(`days must be a whole number from 1 to ${KEEP_DAYS}`);
    }
    const to = dayOf(now() - DAY_MS);
    const from = dayOf(now() - days * DAY_MS);
    const modules = await Promise.all(
      Object.entries(questions).map(async ([section, m]) => ({
        ...m,
        rows: await rowsFor(ddb, tableName, section, from, to),
      })),
    );
    const { text, total } = summaryText({ from, to, modules });
    if (total > 0) {
      await sns.send(
        new PublishCommand({ TopicArn: topicArn, Subject: `Learn feedback: ${total} from ${from} to ${to}`, Message: text }),
      );
    }
    // Counts only: a comment never reaches the logs.
    log(JSON.stringify({ from, to, total, sent: total > 0 }));
    return { from, to, total, sent: total > 0 };
  };
}
