/**
 * Offline tests for one tutor request, from the token to the last byte. They run
 * the real handler core and the real store against an in-memory table that
 * evaluates the store's own expressions (__fixtures__/ddb.mjs), and a stubbed
 * Anthropic client, so every money branch is covered with no AWS, no model call
 * and no packaged corpus.
 *
 * The stub speaks the Messages wire format: usage arrives split across
 * `message_start` (the input legs) and `message_delta` (the final output count
 * and the stop reason). That split is the thing most likely to be got wrong, so
 * the stub reproduces it.
 *
 * Run: `cd lambda/tutor && npm ci && npm test`
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FetchError } from "aws-jwt-verify/error";
import {
  createHandlerCore,
  MAX_OPEN_QUESTIONS,
  RATE_CARD_INVALID,
} from "./tutor-handler.mjs";
import { createTutorStore } from "./tutor-store.mjs";
import {
  MAX_QUESTION_CHARS,
  TUTOR_CODES,
  TUTOR_ERROR_SENTINEL,
  TUTOR_META_SENTINEL,
} from "./tutor-core.mjs";
import {
  MAX_OUTPUT_TOKENS,
  MODEL_IDS,
  MODEL_LABELS,
  TRIAL_QUESTIONS,
  TRIAL_TRIES_PER_DAY,
  USAGE_SHAPE_UNRECOGNIZED,
  creditsForUsage,
} from "./tutor-billing.mjs";
import { heldRow, table, wallet } from "./__fixtures__/ddb.mjs";
import { captured, entries } from "./__fixtures__/console.mjs";

const CORPUS = { "00-prereqs": { title: "Prereqs", headings: ["A"], text: "lesson body" } };
const LESSON = "00-prereqs";
// Sized under the fixture lesson's worst case, so settling has something to give
// back. Expectations come from the billing kernel, never from typed-in figures.
const USAGE = { input_tokens: 200, output_tokens: 400 };

const textDelta = (text) => ({ type: "content_block_delta", delta: { type: "text_delta", text } });

/** An Anthropic client that streams `texts`, then stops for `stop`. */
function anthropic({ texts = ["Hel", "lo"], usage = USAGE, stop = "end_turn", fail, before } = {}) {
  const sent = [];
  return {
    sent,
    options: [],
    messages: {
      async create(params, options) {
        sent.push(params);
        this.lastOptions = options;
        await before?.(sent.length);
        const { output_tokens, ...input } = usage ?? {};
        return (async function* () {
          if (usage) yield { type: "message_start", message: { usage: { ...input, output_tokens: 0 } } };
          // A thinking delta carries no text for the member and must be skipped.
          yield { type: "content_block_delta", delta: { type: "thinking_delta", thinking: "hmm" } };
          for (const t of texts) yield textDelta(t);
          if (fail) throw fail;
          yield { type: "message_delta", delta: { stop_reason: stop }, usage: usage ? { output_tokens } : undefined };
          yield { type: "message_stop" };
        })();
      },
    },
  };
}

/** Token "t:<sub>" is valid; anything else is not. */
const verifier = {
  async verify(token) {
    if (!token.startsWith("t:")) throw new Error("bad signature");
    return { sub: token.slice(2) };
  },
};

function world({ rows = {}, client = anthropic(), trialDailyLimit = 100, now, fault, ...over } = {}) {
  const ddb = table(rows, { fault });
  const store = createTutorStore({ table: "wallets", ddb, ...(now ? { now } : {}) });
  const core = createHandlerCore({
    client,
    corpus: CORPUS,
    verifier,
    store,
    rateFactor: 1, // FICTIONAL: isolates the flow under test
    trialDailyLimit,
    ...over,
  });
  /** Send one request and read the reply the way a client does. */
  async function ask(body = {}, { sub = "ada", token = `t:${sub}`, stream } = {}) {
    const chunks = [];
    let ends = 0;
    const sink = stream ?? { write: (s) => chunks.push(s), end: () => (ends += 1) };
    await core(
      {
        headers: token ? { "x-tutor-auth": token } : {},
        body: typeof body === "string" ? body : JSON.stringify({ slug: LESSON, question: "hi", ...body }),
      },
      sink
    );
    const text = chunks.join("");
    const errorAt = text.indexOf(TUTOR_ERROR_SENTINEL);
    const metaAt = text.indexOf(TUTOR_META_SENTINEL);
    const cut = [errorAt, metaAt].filter((n) => n >= 0);
    return {
      raw: text,
      ends,
      text: cut.length ? text.slice(0, Math.min(...cut)) : text,
      error: errorAt >= 0 ? JSON.parse(text.slice(errorAt + TUTOR_ERROR_SENTINEL.length)) : null,
      meta: metaAt >= 0 ? JSON.parse(text.slice(metaAt + TUTOR_META_SENTINEL.length)) : null,
    };
  }
  return { ddb, client, ask, core };
}

const plan = (tier, credits = 1_000, more = {}) => ({ "WALLET#ada": wallet({ tier, credits, ...more }) });

// ---- who may ask -------------------------------------------------------------

test("every request needs a valid token: no anonymous path, not even for Haiku or a status", async () => {
  const w = world({ rows: plan("pro") });
  for (const body of [{}, { model: "haiku-4-5" }, { status: true }, { slug: "nope" }, "{}", "x".repeat(20_000)]) {
    for (const token of [null, "", "expired"]) {
      const reply = await w.ask(body, { token });
      assert.equal(reply.error?.code, "sign_in", `${JSON.stringify(body).slice(0, 40)} with token ${token}`);
      assert.equal(reply.text, "");
    }
  }
  assert.equal(w.client.sent.length, 0, "the model was never called");
  assert.equal(w.ddb.calls.length, 0, "no row was read for someone we cannot name");
});

test("a pool whose keys cannot be fetched is our fault, not the member's session", async () => {
  const w = world({
    verifier: { verify: async () => Promise.reject(new FetchError("https://pool", "timeout")) },
  });
  assert.equal((await w.ask()).error.code, "unavailable");
});

test("without a pool, a table or a usable factor it refuses everything, and a bad factor says so", async () => {
  assert.equal((await world({ verifier: undefined }).ask()).error.code, "unavailable");
  assert.equal((await world({ store: undefined }).ask()).error.code, "unavailable");
  for (const rateFactor of [undefined, NaN, 0, -1, Infinity]) {
    let w;
    const lines = await captured(async () => {
      w = world({ rows: plan("pro"), rateFactor });
      assert.equal((await w.ask()).error.code, "unavailable", `factor ${rateFactor}`);
    });
    // Never metered at raw cost: that is a rate no other surface charges (rule 5).
    assert.equal(w.client.sent.length + w.ddb.calls.length, 0);
    assert.ok(lines.error.some((l) => l.includes(RATE_CARD_INVALID)), "the misconfiguration must alarm");
  }
});

test("each plan reaches its own models and no others", async () => {
  const expected = {
    plus: ["haiku-4-5", "sonnet-5"],
    pro: ["haiku-4-5", "sonnet-5", "opus-5", "fable-5"],
  };
  for (const [tier, models] of Object.entries(expected)) {
    for (const model of Object.keys(MODEL_IDS)) {
      const w = world({ rows: plan(tier) });
      const reply = await w.ask({ model });
      if (models.includes(model)) {
        assert.equal(reply.error, null, `${tier} should have ${model}`);
        assert.equal(w.client.sent[0].model, MODEL_IDS[model]);
        assert.equal(reply.meta.label, MODEL_LABELS[model]);
      } else {
        // Refused, never answered by a different model.
        assert.equal(reply.error.code, "not_in_plan", `${tier} must not have ${model}`);
        assert.equal(w.client.sent.length, 0);
        assert.equal(w.ddb.writes().length, 0);
      }
    }
  }
});

test("a model name nobody offers is refused; none at all means the plan's default", async () => {
  const w = world({ rows: plan("plus") });
  assert.equal((await w.ask({ model: "gpt-9" })).error.code, "not_in_plan");
  assert.equal((await w.ask({ model: ["sonnet-5"] })).error.code, "not_in_plan");
  assert.equal((await w.ask()).meta.model, "sonnet-5");
  assert.equal((await world({ rows: plan("pro") }).ask()).meta.model, "opus-5");
});

test("Haiku is charged like the rest for a member with a plan", async () => {
  const w = world({ rows: plan("plus") });
  const reply = await w.ask({ model: "haiku-4-5" });
  const cost = creditsForUsage("haiku-4-5", USAGE, { factor: 1 });
  assert.ok(cost > 0);
  assert.equal(reply.meta.credits, cost);
  assert.equal(w.ddb.credits("ada"), 1_000 - cost);
});

test("a former subscriber spends purchased credits on Plus's models, charged", async () => {
  const rows = { "WALLET#ada": wallet({ tier: "free", credits: 500 }) };
  const w = world({ rows });
  const reply = await w.ask({ model: "sonnet-5" });
  assert.equal(reply.meta.credits, creditsForUsage("sonnet-5", USAGE, { factor: 1 }));
  assert.equal((await w.ask({ model: "opus-5" })).error.code, "not_in_plan");
  assert.equal(w.ddb.row("TRIAL#ada"), undefined, "credits are spent before any free question");
});

test("a debt pauses all spending and the trial, and says so", async () => {
  for (const row of [
    { tier: "pro", credits: 900, debt: 40 },
    { tier: "free", credits: 0, debt: 40 },
  ]) {
    const w = world({ rows: { "WALLET#ada": wallet(row) } });
    assert.equal((await w.ask()).error.code, "spending_paused");
    assert.equal(w.ddb.writes().length + w.client.sent.length, 0);
  }
});

test("a debt that appears between the read and the hold is still caught", async () => {
  const w = world({
    rows: plan("pro"),
    fault: () => {
      w.ddb.row("WALLET#ada").clawbackOwedCredits = { N: "10" };
    },
  });
  assert.equal((await w.ask()).error.code, "spending_paused");
  assert.equal(w.client.sent.length, 0);
});

test("a refusal for credits says how many the balance has to cover", async () => {
  const w = world({ rows: plan("pro", 10) });
  const { error } = await w.ask({ model: "fable-5" });
  assert.equal(error.code, "not_enough_credits");
  assert.ok(error.needed > 10);
  // Exactly the amount that is enough.
  const enough = world({ rows: plan("pro", error.needed) });
  assert.equal((await enough.ask({ model: "fable-5" })).error, null);
  const short = world({ rows: plan("pro", error.needed - 1) });
  assert.equal((await short.ask({ model: "fable-5" })).error.needed, error.needed);
});

test("credits too few for a question do not lock an account out of its free ones", async () => {
  const rows = () => ({ "WALLET#ada": wallet({ tier: "free", credits: 1 }) });
  // A factor that puts even Haiku's hold above the balance. FICTIONAL.
  const setup = (more = {}) => world({ rows: rows(), rateFactor: 5, ...more });
  for (const body of [{}, { model: "haiku-4-5" }]) {
    const w = setup();
    assert.equal(JSON.parse((await w.ask({ status: true })).raw).trialLeft, TRIAL_QUESTIONS);
    const reply = await w.ask(body);
    assert.equal(reply.error, null);
    assert.equal(reply.meta.model, "haiku-4-5");
    assert.equal(reply.meta.trialLeft, TRIAL_QUESTIONS - 1);
    assert.equal(w.ddb.credits("ada"), 1, "the credit is still there");
  }
  // Another model was asked for, so Haiku does not answer in its place.
  const w = setup();
  assert.equal((await w.ask({ model: "sonnet-5" })).error.code, "not_enough_credits");
  // With no free question to give, the reason is still the credits.
  for (const more of [{ trialDailyLimit: 0 }, { rows: { ...rows(), "TRIALDAY#2026-12-26": { questions: { N: "100" } } }, now: () => Date.parse("2026-12-26T12:00:00Z") }]) {
    assert.equal((await setup(more).ask()).error.code, "not_enough_credits");
  }
  // A plan has no free questions.
  assert.equal((await world({ rows: plan("plus", 1), rateFactor: 5 }).ask()).error.code, "not_enough_credits");
});

test("not enough credits is refused before the model is called", async () => {
  for (const credits of [0, 1]) {
    const w = world({ rows: plan("pro", credits) });
    assert.equal((await w.ask({ model: "fable-5" })).error.code, "not_enough_credits");
    assert.equal(w.client.sent.length, 0);
    assert.equal(w.ddb.credits("ada"), credits);
  }
});

// ---- the free trial ------------------------------------------------------------

test("an account with nothing gets Haiku for free, is told what is left, and no wallet row appears", async () => {
  const w = world();
  const reply = await w.ask();
  assert.equal(reply.text, "Hello");
  assert.equal(w.client.sent[0].model, MODEL_IDS["haiku-4-5"]);
  assert.equal(reply.meta.credits, 0);
  assert.equal(reply.meta.trialLeft, TRIAL_QUESTIONS - 1);
  assert.equal(w.ddb.row("WALLET#ada"), undefined, "a trial is not a wallet grant");
  assert.equal((await w.ask({ model: "sonnet-5" })).error.code, "not_in_plan");
});

test("the count stops at the cap, for good", async () => {
  const w = world();
  for (let i = TRIAL_QUESTIONS - 1; i >= 0; i--) assert.equal((await w.ask()).meta.trialLeft, i);
  assert.equal((await w.ask()).error.code, "trial_used");
  assert.equal(w.client.sent.length, TRIAL_QUESTIONS);
  assert.equal(w.ddb.trialUsed("ada"), TRIAL_QUESTIONS);
});

test("requests that arrive together cannot pass the cap", async () => {
  // The store alone, so the limit on open questions does not hide the race: every
  // caller has read the same count before any of them writes.
  const ddb = table({ "TRIAL#ada": { questions: { N: "7" } } });
  const store = createTutorStore({ table: "wallets", ddb });
  const results = await Promise.allSettled(
    Array.from({ length: 40 }, (_, i) =>
      store.holdTrial("ada", `request-${i}`, { max: TRIAL_QUESTIONS, maxTries: 100, maxOpen: 100 })
    )
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, TRIAL_QUESTIONS - 7);
  assert.equal(ddb.trialUsed("ada"), TRIAL_QUESTIONS);
});

test("a free question that fails before an answer is given back", async () => {
  for (const client of [
    anthropic({ texts: [], fail: new Error("overloaded") }),
    anthropic({ texts: [], stop: "refusal" }),
    anthropic({ texts: ["  \n"] }),
    { sent: [], messages: { create: async () => Promise.reject(new Error("429")) } },
  ]) {
    const w = world({ client });
    await captured(async () => assert.ok((await w.ask()).error));
    assert.equal(w.ddb.trialUsed("ada"), 0);
  }
});

test("the whole site's free questions stop at the daily limit, and start again the next day", async () => {
  let clock = Date.parse("2026-12-26T23:50:00Z");
  const w = world({ trialDailyLimit: 3, now: () => clock });
  // One person with many accounts is exactly what this limit is for.
  for (const sub of ["a", "b", "c"]) assert.equal((await w.ask({}, { sub })).error, null);
  const lines = await captured(async () => {
    assert.equal((await w.ask({}, { sub: "d" })).error.code, "trial_paused");
  });
  assert.equal(entries(lines.warn, "tutorTrialDailyLimit").length, 1, "reaching the limit must alarm");
  assert.equal(w.ddb.trialUsed("d"), 0, "a question that was not asked is not counted");
  assert.equal(w.client.sent.length, 3);
  clock += 15 * 60_000;
  assert.equal((await w.ask({}, { sub: "d" })).error, null);
});

test("a member with no free questions left cannot use up the day for others", async () => {
  const w = world({ rows: { "TRIAL#ada": { questions: { N: String(TRIAL_QUESTIONS) } } }, trialDailyLimit: 1 });
  for (let i = 0; i < 5; i++) assert.equal((await w.ask()).error.code, "trial_used");
  assert.equal((await w.ask({}, { sub: "bea" })).error, null);
});

test("one account cannot use up the site's day with questions that are declined or fail", async () => {
  let clock = Date.parse("2026-12-26T12:00:00Z");
  const client = anthropic({ texts: [], stop: "refusal" });
  const w = world({ client, trialDailyLimit: 200, now: () => clock });
  for (let i = 0; i < TRIAL_TRIES_PER_DAY; i++) assert.equal((await w.ask()).error.code, "declined");
  assert.equal((await w.ask()).error.code, "trial_day_limit");
  assert.equal(client.sent.length, TRIAL_TRIES_PER_DAY);
  assert.equal(w.ddb.trialUsed("ada"), 0, "and still none of the 10 is gone");
  assert.equal((await w.ask({}, { sub: "bea" })).error.code, "declined", "others are not affected");

  clock += 24 * 60 * 60_000;
  assert.equal((await w.ask()).error.code, "declined", "the next day starts from zero");
  const days = Object.keys(w.ddb.row("TRIAL#ada")).filter((k) => k.startsWith("tutorTries#"));
  assert.deepEqual(days, ["tutorTries#2026-12-27"], "yesterday's count is not kept");
});

test("a daily limit of 0, or one that is not a number, turns the trial off", async () => {
  for (const trialDailyLimit of [0, NaN, -5, 2.5, undefined]) {
    const rows = { "TRIAL#bea": { questions: { N: String(TRIAL_QUESTIONS) } } };
    const w = world({ rows, trialDailyLimit: trialDailyLimit ?? 0 });
    // Someone who has asked nothing must not read that they used them all.
    assert.equal((await w.ask()).error.code, "trial_off");
    assert.equal((await w.ask({}, { sub: "bea" })).error.code, "trial_used");
    const status = JSON.parse((await w.ask({ status: true })).raw);
    assert.equal(status.access, "trial_off");
    assert.equal(status.trialLeft, 0, "what can be used now");
    assert.equal(w.client.sent.length, 0);
  }
  const paid = world({ rows: plan("plus"), trialDailyLimit: 0 });
  assert.equal((await paid.ask()).error, null, "plans are unaffected");
});

// ---- what an answer costs ------------------------------------------------------

test("the most it can cost is held first, and settling leaves exactly real usage charged", async () => {
  let duringAnswer;
  const client = anthropic({ before: () => (duringAnswer = w.ddb.credits("ada")) });
  const w = world({ rows: plan("pro"), client });
  let reply;
  const lines = await captured(async () => (reply = await w.ask({ model: "opus-5" })));
  const cost = creditsForUsage("opus-5", USAGE, { factor: 1 });
  assert.ok(1_000 - duringAnswer > cost, "the hold covers more than this answer cost");
  assert.equal(w.ddb.credits("ada"), 1_000 - cost);
  assert.deepEqual(reply.meta, {
    model: "opus-5",
    label: MODEL_LABELS["opus-5"],
    cutShort: false,
    credits: cost,
    balance: 1_000 - cost,
  });
  assert.equal(reply.ends, 1);

  // Both halves leave a record, tied together, in credits and never in money.
  const [reserve] = entries(lines.log, "tutorReserve");
  const [settle] = entries(lines.log, "tutorSettle");
  assert.equal(reserve.reservedCredits, 1_000 - duringAnswer);
  assert.equal(settle.requestId, reserve.requestId);
  assert.equal(settle.chargedCredits, cost);
  assert.equal(settle.chargedCredits + settle.refundedCredits, reserve.reservedCredits);
  // The four token counts, so a charge can be checked and tutor-rates.mjs can read them.
  assert.deepEqual(Object.keys(settle.tokens), ["input", "output", "cacheRead", "cacheWrite"]);
  assert.doesNotMatch(lines.log.join("\n"), /usd|dollar|\$\d/i);
  assert.doesNotMatch(lines.log.join("\n"), /lesson body|"hi"/, "no learner content in the log");
});

test("the hold covers each model's own output ceiling, the one on the wire", async () => {
  for (const model of ["opus-5", "fable-5"]) {
    const w = world({ rows: plan("pro", 1_000_000) });
    const lines = await captured(() => w.ask({ model }));
    const { reservedCredits } = entries(lines.log, "tutorReserve")[0];
    assert.equal(w.client.sent[0].max_tokens, MAX_OUTPUT_TOKENS[model]);
    const outputAlone = creditsForUsage(
      model,
      { input_tokens: 0, output_tokens: MAX_OUTPUT_TOKENS[model] },
      { factor: 1 }
    );
    assert.ok(reservedCredits >= outputAlone, `${model}: ${reservedCredits} < ${outputAlone}`);
  }
});

test("usage past the estimate is never charged past the hold", async () => {
  const w = world({
    rows: plan("pro"),
    client: anthropic({ usage: { input_tokens: 900_000, output_tokens: 800 } }),
  });
  let reply;
  const lines = await captured(async () => (reply = await w.ask()));
  assert.equal(reply.meta.credits, entries(lines.log, "tutorReserve")[0].reservedCredits);
  assert.equal(w.ddb.credits("ada"), 1_000 - reply.meta.credits);
});

test("the factor scales the hold and the charge together", async () => {
  const run = async (rateFactor) => {
    const w = world({ rows: plan("pro", 100_000), rateFactor });
    let reply;
    const lines = await captured(async () => (reply = await w.ask()));
    return { held: entries(lines.log, "tutorReserve")[0].reservedCredits, charged: reply.meta.credits };
  };
  const [one, three] = [await run(1), await run(3)]; // both FICTIONAL
  assert.ok(three.held > one.held);
  assert.equal(three.charged, creditsForUsage("opus-5", USAGE, { factor: 3 }));
  assert.equal(one.charged, creditsForUsage("opus-5", USAGE, { factor: 1 }));
});

test("a cut-off answer is charged for real usage and says it was cut short", async () => {
  const w = world({ rows: plan("plus"), client: anthropic({ stop: "max_tokens" }) });
  const reply = await w.ask();
  assert.equal(reply.text, "Hello");
  assert.equal(reply.meta.cutShort, true);
  assert.equal(reply.meta.credits, creditsForUsage("sonnet-5", USAGE, { factor: 1 }));
});

test("a refusal, an empty answer or a failure charges nothing", async () => {
  const cases = [
    [anthropic({ texts: [], stop: "refusal" }), "declined"],
    [anthropic({ texts: ["part of an ans"], stop: "refusal" }), "declined"],
    [anthropic({ texts: [], stop: "max_tokens" }), "failed"], // spent it all thinking
    [anthropic({ texts: [], stop: "end_turn" }), "failed"],
    [anthropic({ texts: ["par"], fail: new Error("reset") }), "failed"], // after input usage arrived
    [anthropic({ stop: null }), "failed"], // cut in the middle, looks like the end
    [{ sent: [], messages: { create: async () => Promise.reject(new Error("529")) } }, "failed"],
  ];
  for (const [client, code] of cases) {
    const w = world({ rows: plan("pro"), client });
    let reply;
    const lines = await captured(async () => (reply = await w.ask()));
    assert.equal(reply.error.code, code);
    assert.equal(reply.error.message, TUTOR_CODES[code]);
    assert.equal(reply.meta, null);
    assert.equal(w.ddb.credits("ada"), 1_000, code);
    assert.equal(entries(lines.log, "tutorSettle")[0].chargedCredits, 0);
    assert.equal(entries(lines.error, "tutorError").length, code === "failed" ? 1 : 0);
  }
});

test("text already written stays in front of the failure marker", async () => {
  const w = world({ rows: plan("pro"), client: anthropic({ texts: ["partial"], fail: new Error("x") }) });
  await captured(async () => assert.equal((await w.ask()).text, "partial"));
});

test("a usage report that cannot be read charges nothing and alarms", async () => {
  const w = world({
    rows: plan("pro"),
    client: {
      messages: {
        create: async () =>
          (async function* () {
            yield textDelta("Answer.");
            yield {
              type: "message_delta",
              delta: { stop_reason: "end_turn" },
              usage: { inputTokens: 5_000, outputTokens: 700 },
            };
          })(),
      },
    },
  });
  const lines = await captured(async () => assert.equal((await w.ask()).meta.credits, 0));
  assert.ok(lines.error.some((l) => l.includes(USAGE_SHAPE_UNRECOGNIZED)));
  assert.equal(w.ddb.credits("ada"), 1_000);
});

// ---- nothing charged twice, nothing held for good ---------------------------------

test("a reader who leaves in the middle is charged real usage, and nothing stays held", async () => {
  const w = world({ rows: plan("pro") });
  let writes = 0;
  await w.ask(
    {},
    {
      stream: {
        write: () => {
          writes += 1;
          throw new Error("write after close");
        },
        end: () => {
          throw new Error("already closed");
        },
      },
    }
  );
  assert.ok(writes > 0);
  assert.equal(w.ddb.credits("ada"), 1_000 - creditsForUsage("opus-5", USAGE, { factor: 1 }));
});

test("the same request id is answered and charged once: sent twice at once, or again later", async () => {
  const w = world({ rows: plan("pro") });
  const body = { requestId: "3f1c0a52-0000-4000-8000-000000000001" };
  const replies = await Promise.all([w.ask(body), w.ask(body)]);
  assert.deepEqual(replies.map((r) => r.error?.code).sort(), ["duplicate", undefined]);
  assert.equal((await w.ask(body)).error.code, "duplicate");
  assert.equal(w.client.sent.length, 1);
  assert.equal(w.ddb.credits("ada"), 1_000 - creditsForUsage("opus-5", USAGE, { factor: 1 }));

  const trial = world();
  await Promise.all([trial.ask(body), trial.ask(body)]);
  assert.equal(trial.ddb.trialUsed("ada"), 1);
  assert.equal(trial.client.sent.length, 1);
});

test("a malformed request id is refused before it can name anything on the wallet row", async () => {
  const w = world({ rows: plan("pro") });
  for (const requestId of ["short", "has spaces in it", "x".repeat(65), "a#b.c[0]-aaaa", 12, null, {}]) {
    assert.equal((await w.ask({ requestId })).error.code, "bad_request", String(requestId));
  }
  assert.equal(w.ddb.calls.length, 0);
});

test("a write whose answer is lost is not taken for somebody else's", async () => {
  // The AWS client repeats a write it got no answer to. The repeat fails its own
  // condition because the first one worked: for the hold that must read as "ours",
  // and for settling as "done", never as a second refund.
  const w = world({ rows: plan("pro"), fault: () => "lost-answer" });
  const reply = await w.ask();
  const cost = creditsForUsage("opus-5", USAGE, { factor: 1 });
  assert.equal(reply.error, null);
  assert.equal(reply.meta.credits, cost);
  assert.equal(w.ddb.credits("ada"), 1_000 - cost);

  const trial = world({ fault: (input) => (input.Key.pk.S.startsWith("TRIAL#") ? "lost-answer" : undefined) });
  assert.equal((await trial.ask()).error, null);
  assert.equal(trial.ddb.trialUsed("ada"), 1);
});

test("a settle that cannot be written is logged, and the next question gives the hold back", async () => {
  let clock = 1_000_000;
  let broken = true;
  const w = world({
    rows: plan("pro"),
    now: () => clock,
    fault: (_input, attempt) => {
      if (broken && attempt >= 2) throw new Error("ProvisionedThroughputExceeded");
    },
  });
  const lines = await captured(async () => {
    const reply = await w.ask();
    assert.equal(reply.text, "Hello", "the member still gets the answer");
    assert.equal(reply.meta.credits, undefined, "and is not told a figure we could not write");
  });
  assert.equal(entries(lines.error, "tutorRefundFailed").length, 1);
  assert.ok(w.ddb.credits("ada") < 1_000);

  broken = false;
  clock += 181_000;
  const later = await captured(async () => {
    const status = JSON.parse((await w.ask({ status: true })).raw);
    assert.equal(status.credits, 1_000);
  });
  assert.equal(entries(later.warn, "tutorHoldReleased").length, 1);
  assert.equal(w.ddb.credits("ada"), 1_000);
});

test("a hold left by a process that died is given back once, however many requests see it", async () => {
  const now = 10_000_000;
  const rows = {
    "WALLET#ada": wallet({ tier: "pro", credits: 600, tutorOpen: { N: "1" }, ...heldRow("dead-request", 400, now - 200_000) }),
    "TRIAL#bea": { questions: { N: "4" }, tutorOpen: { N: "1" }, ...heldRow("dead-trial", 1, now - 200_000) },
  };
  const w = world({ rows, now: () => now });
  await captured(() => Promise.all(Array.from({ length: 6 }, () => w.ask({ status: true }))));
  assert.equal(w.ddb.credits("ada"), 1_000);
  await Promise.all(Array.from({ length: 6 }, () => w.ask({ status: true }, { sub: "bea" })));
  assert.equal(w.ddb.trialUsed("bea"), 3);
});

test("the limit on open questions holds for requests that arrive together", async () => {
  for (const rows of [plan("pro", 100_000), {}, { "WALLET#ada": wallet({ tier: "free", credits: 100_000 }) }]) {
    const w = world({ rows, client: anthropic({ before: () => stalls(50) }) });
    const replies = await Promise.all(Array.from({ length: 20 }, () => w.ask()));
    assert.equal(w.client.sent.length, MAX_OPEN_QUESTIONS);
    const codes = replies.filter((r) => r.error).map((r) => r.error.code);
    assert.deepEqual([...new Set(codes)], ["rate_limited"]);
    // And the places come back, however the questions ended.
    await Promise.all(Array.from({ length: MAX_OPEN_QUESTIONS }, async () => assert.equal((await w.ask()).error, null)));
  }
});

test("a question that fails, or whose process died, frees its place", async () => {
  const w = world({ rows: plan("pro"), client: anthropic({ texts: [], stop: "refusal" }) });
  for (let i = 0; i < MAX_OPEN_QUESTIONS * 3; i++) assert.equal((await w.ask()).error.code, "declined");

  const now = 10_000_000;
  const dead = { ...heldRow("dead-1", 10, now - 200_000), ...heldRow("dead-2", 10, now - 200_000) };
  const after = world({
    rows: { "WALLET#ada": wallet({ tier: "pro", credits: 500, tutorOpen: { N: "2" }, ...dead }) },
    now: () => now,
  });
  await captured(async () => assert.equal((await after.ask()).error, null));
  assert.deepEqual(after.ddb.row("WALLET#ada").tutorOpen, { N: "0" });
});

test("a hold that may still be running is left alone, and counts against the open questions", async () => {
  const now = 10_000_000;
  const open = Object.assign(
    {},
    ...Array.from({ length: MAX_OPEN_QUESTIONS }, (_, i) => heldRow(`running-${i}`, 10, now - 60_000))
  );
  const w = world({ rows: { "WALLET#ada": wallet({ tier: "pro", credits: 500, tutorOpen: { N: String(MAX_OPEN_QUESTIONS) }, ...open }) }, now: () => now });
  assert.equal((await w.ask()).error.code, "rate_limited");
  assert.equal(w.ddb.credits("ada"), 500);
});

test("markers of settled requests are removed after a while, not before", async () => {
  let clock = 1_000_000;
  const w = world({ rows: plan("pro"), now: () => clock });
  await w.ask();
  const markers = () => Object.keys(w.ddb.row("WALLET#ada")).filter((k) => k.startsWith("tutorHold#")).length;
  assert.equal(markers(), 1);
  clock += 5 * 60_000;
  await w.ask({ status: true });
  assert.equal(markers(), 1);
  clock += 11 * 60_000;
  await w.ask({ status: true });
  assert.equal(markers(), 0);
  assert.equal(w.ddb.credits("ada"), 1_000 - creditsForUsage("opus-5", USAGE, { factor: 1 }));
});

test("a wallet that disappears while the answer is written is not created again", async () => {
  // The account was closed in the meantime. Giving credits back to a missing row
  // would mint a wallet nobody paid for (rule 11).
  const client = anthropic({ before: () => w.ddb.store.delete("WALLET#ada") });
  const w = world({ rows: plan("pro"), client });
  await w.ask();
  assert.equal(w.ddb.row("WALLET#ada"), undefined);
});

test("no write can ever touch the attribute the table expires rows by", async () => {
  const w = world({ rows: plan("pro") });
  await w.ask();
  await w.ask({}, { sub: "bea" });
  assert.ok(w.ddb.writes().length >= 5);
  assert.doesNotMatch(JSON.stringify(w.ddb.calls), new RegExp("expires" + "At"));
});

// ---- time ------------------------------------------------------------------------

/**
 * A stall that outlives the deadline and then settles harmlessly. The timer is
 * REF'd on purpose: the handler's own deadline is not, and with nothing holding
 * the event loop open Node cancels the pending test.
 */
const stalls = (ms = 200) =>
  new Promise((resolve) => setTimeout(() => resolve({ done: true, value: undefined }), ms));

test("a stream that goes silent, or never starts, is stopped, reported and not charged", async () => {
  for (const create of [async () => ({ [Symbol.asyncIterator]: () => ({ next: () => stalls() }) }), () => stalls()]) {
    let signal;
    const w = world({
      rows: plan("pro"),
      deadlineMs: 20,
      client: { messages: { create: (_params, options) => ((signal = options.signal), create()) } },
    });
    await captured(async () => assert.equal((await w.ask()).error.code, "failed"));
    assert.equal(signal.aborted, true, "the model is told to stop writing");
    assert.equal(w.ddb.credits("ada"), 1_000);
  }
});

test("a model that thinks for a long time does not leave the connection silent", async () => {
  const w = world({
    rows: plan("pro"),
    heartbeatMs: 10,
    client: anthropic({ before: () => stalls(60) }),
  });
  const reply = await w.ask();
  assert.match(reply.raw, /^\n+Hello</, "newlines before the first word, none inside the answer");
  const status = await world({ rows: plan("pro") }).ask({ status: true });
  assert.equal(JSON.parse(status.raw).access, "plan");
});

test("time spent before the model call counts too", async () => {
  // A deadline that started at the model call let a slow sign-in check push the
  // whole request past the function's own timeout, which settles nothing.
  const w = world({
    rows: plan("pro"),
    deadlineMs: 40,
    verifier: { verify: async () => (await stalls(30), { sub: "ada" }) },
    client: { messages: { create: () => stalls(30) } },
  });
  await captured(async () => assert.equal((await w.ask()).error.code, "failed"));
});

// ---- what is sent, and what is refused ----------------------------------------------

test("a request without a lesson and a question, or with one we do not have, never reaches the model", async () => {
  const w = world({ rows: plan("pro") });
  const cases = [
    [{ slug: "does-not-exist" }, "unknown_lesson"],
    [{ slug: "__proto__" }, "unknown_lesson"],
    [{ slug: "constructor" }, "unknown_lesson"],
    [{ question: "   " }, "bad_request"],
    [{ question: { text: "hi" } }, "bad_request"],
    ["not json", "bad_request"],
    ["null", "bad_request"],
    [{ question: "q".repeat(MAX_QUESTION_CHARS + 1) }, "too_long"],
    [{ question: "x".repeat(17 * 1024) }, "too_long"],
    // About 7k UTF-16 units but 21 KiB of UTF-8: the gate counts bytes.
    [{ question: "⊗".repeat(7 * 1024) }, "too_long"],
  ];
  for (const [body, code] of cases) {
    assert.equal((await w.ask(body)).error?.code, code, JSON.stringify(body).slice(0, 60));
  }
  assert.equal(w.client.sent.length + w.ddb.writes().length, 0);
  assert.equal((await w.ask({ question: "q".repeat(MAX_QUESTION_CHARS) })).error, null);
});

test("the lesson is the cached prefix and the question sits outside it", async () => {
  // Cost here is mostly input: the whole lesson goes with every question. Losing
  // the breakpoint has no symptom anyone would see.
  const w = world({ rows: plan("pro") });
  await w.ask({ question: "what is a qubit" });
  const { system, messages } = w.client.sent[0];
  assert.deepEqual(system[0].cache_control, { type: "ephemeral" });
  assert.ok(system[0].text.includes("lesson body"));
  assert.doesNotMatch(system[0].text, /what is a qubit|ada/);
  assert.deepEqual(messages, [{ role: "user", content: "what is a qubit" }]);
});

test("each model is sent only parameters it accepts", async () => {
  for (const model of Object.keys(MODEL_IDS)) {
    const w = world({ rows: plan("pro") });
    await w.ask({ model });
    for (const banned of ["temperature", "top_p", "top_k"]) assert.equal(w.client.sent[0][banned], undefined);
    if (model === "fable-5") assert.equal(w.client.sent[0].thinking, undefined);
  }
});

test("a status answers who you are to the tutor, without asking anything", async () => {
  const w = world({ rows: { ...plan("plus", 321), "TRIAL#bea": { questions: { N: "4" } } } });
  const status = async (sub) => JSON.parse((await w.ask({ status: true }, { sub })).raw);
  assert.deepEqual(await status("ada"), {
    access: "plan",
    tier: "plus",
    credits: 321,
    creditsOwed: 0,
    models: [
      { id: "haiku-4-5", label: MODEL_LABELS["haiku-4-5"] },
      { id: "sonnet-5", label: MODEL_LABELS["sonnet-5"] },
    ],
    defaultModel: "sonnet-5",
  });
  const bea = await status("bea");
  assert.equal(bea.access, "trial");
  assert.equal(bea.trialLeft, TRIAL_QUESTIONS - 4);
  assert.equal(w.client.sent.length + w.ddb.writes().length, 0);
});
