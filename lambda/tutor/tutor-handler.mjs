/**
 * One tutor request, from the token to the last byte. Everything it needs is
 * injected, so it is tested (index.test.mjs) without the Lambda runtime, a model
 * call, a table or a packaged corpus. index.mjs wires the real ones.
 *
 * WHO MAY ASK. Every request carries a valid ID token from the member pool; there
 * is no anonymous path. What a member may then do is `entitlement` in
 * tutor-billing.mjs: a plan's models or remaining credits, charged, or a few free
 * questions, counted. Without a user pool, a wallet table and a rate factor the
 * function refuses everything.
 *
 * WHAT IT COSTS. The most an answer could cost is held before the model is called
 * and the difference from real usage is given back after (tutor-store.mjs). Real
 * usage is charged only for an answer the member got. A refusal or a failure
 * costs nothing.
 */
import { randomUUID } from "node:crypto";
import { FetchError } from "aws-jwt-verify/error";
import {
  buildSystemPrompt,
  MAX_QUESTION_CHARS,
  TUTOR_CODES,
  TUTOR_ERROR_SENTINEL,
  TUTOR_META_SENTINEL,
} from "./tutor-core.mjs";
import {
  MODEL_IDS,
  MODEL_LABELS,
  MAX_OUTPUT_TOKENS,
  TRIAL_MODEL,
  TRIAL_QUESTIONS,
  TRIAL_TRIES_PER_DAY,
  USAGE_SHAPE_UNRECOGNIZED,
  creditsForUsage,
  entitlement,
  estimateTokens,
  maxCreditsFor,
  modelRequestOptions,
  readUsage,
} from "./tutor-billing.mjs";
import { Refusal } from "./tutor-store.mjs";

/** Pinned log line for a wallet deployed WITHOUT a usable rate factor. Emitted
 *  once per cold start so the misconfiguration can alarm (a metric filter matches
 *  this literal): from outside it looks the same as a tutor switched off on
 *  purpose. Never logs the offending value, which could be the real one mistyped
 *  (rule 6). */
export const RATE_CARD_INVALID =
  "tutor: rate card missing or invalid; paid tutor disabled";

// A real request is tiny; anything larger is refused before it is decoded or
// parsed, so no caller can make this burn CPU parsing a multi-MB body.
const MAX_BODY_BYTES = 16 * 1024;

/**
 * How long one request may take, from its first line, before it is stopped. It
 * has to end well inside the function's Timeout (template.test.mjs compares the
 * two): when the runtime kills a process nothing below runs, so the member would
 * see half an answer presented as a whole one, and the hold would stay taken
 * until their next question. The gap is for settling and closing the stream.
 */
export const REQUEST_DEADLINE_MS = 90_000;

/**
 * While the model is still thinking nothing is written, and the edge gives up on a
 * silent origin after 60 seconds: the member would see an error for an answer they
 * are then charged for. So a newline goes out this often until the first word.
 * Readers trim what comes before the answer.
 */
export const HEARTBEAT_MS = 15_000;

/** Questions one member can have in progress. Two lets a second tab work; more
 *  would let one member take every slot of the function's reserved concurrency.
 *  The write that places the hold enforces it, so requests sent together cannot
 *  all slip past a count they read before any of them wrote. */
export const MAX_OPEN_QUESTIONS = 2;

/** A request id becomes an attribute name on the wallet row, so its shape is
 *  fixed. A UUID fits. */
const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

const BODY_TOO_LARGE = Symbol("bodyTooLarge");

function parseBody(event) {
  if (!event?.body) return {};
  // Bytes on the wire, not string length, and measured BEFORE base64-decoding:
  // the point of the gate is to not materialize a huge body.
  if (Buffer.byteLength(event.body, "utf8") > MAX_BODY_BYTES) return BODY_TOO_LARGE;
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  try {
    const body = JSON.parse(raw);
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

/**
 * Runs out after `ms`. `race` turns a call that never answers into a normal
 * throw, which the handler's catch can settle and report; `signal` stops the
 * model from writing an answer nobody will see.
 */
function deadline(ms) {
  const controller = new AbortController();
  let timer;
  const expired = new Promise((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`tutor request exceeded ${ms}ms`));
      controller.abort();
    }, ms);
    timer.unref?.();
  });
  // Nothing may be racing at the moment it fires.
  expired.catch(() => {});
  return {
    signal: controller.signal,
    race: (promise) => Promise.race([promise, expired]),
    clear: () => clearTimeout(timer),
  };
}

const log = (fields) => console.log(JSON.stringify(fields));

/**
 * Write the answer to `out` and return what the provider reported. Throws when
 * the stream fails, stalls, or ends without saying why it stopped: a connection
 * cut in the middle can look exactly like the end.
 */
async function streamAnswer({ client, model, systemText, question, out, time }) {
  const request = {
    model: MODEL_IDS[model],
    // Per model: thinking mode and effort. Every knob in there is a 400 on at
    // least one roster model.
    ...modelRequestOptions(model),
    // Thinking bills as OUTPUT and counts against this same ceiling, which is why
    // it is per model too: fable-5 cannot be told not to think. The hold is sized
    // from this same number, or it would stop being a bound.
    max_tokens: MAX_OUTPUT_TOKENS[model],
    // The lesson text is byte-identical for every question on a lesson, so it is a
    // perfect cache prefix. The breakpoint goes at the END of `system`: the API
    // renders tools -> system -> messages, so this caches everything stable and
    // leaves the question, the only varying part, outside the prefix.
    //
    // The minimum cacheable prefix depends on the model and does NOT rise with it:
    // 4,096 tokens on haiku-4-5, 1,024 on sonnet-5, 512 on opus-5 and fable-5.
    // Under the minimum the request is accepted and simply does not cache.
    // Re-measure with probe-tokens.mjs if lesson text shrinks.
    //
    // Do NOT put anything per-request ahead of this point. A timestamp, a user id
    // or a reordered heading list restores full input cost with no visible symptom.
    system: [{ type: "text", text: systemText, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: question }],
    stream: true,
  };
  const response = await time.race(
    client.messages.create(request, { signal: time.signal, maxRetries: 1 })
  );
  const events = response[Symbol.asyncIterator]();
  let usage = null;
  let stopReason = null;
  let answered = false;
  for (;;) {
    const next = await time.race(events.next());
    if (next.done) break;
    const ev = next.value;
    if (ev?.type === "content_block_delta" && ev.delta?.type === "text_delta") {
      if (ev.delta.text.trim()) answered = true;
      out.write(ev.delta.text);
    } else if (ev?.type === "message_start" && ev.message?.usage) {
      // Usage arrives in TWO events. `message_start` carries the input legs and
      // `message_delta` the final output count, so reading either alone bills
      // half the answer at zero. Merge, do not replace.
      usage = { ...ev.message.usage };
    } else if (ev?.type === "message_delta") {
      if (ev.usage) usage = { ...usage, ...ev.usage };
      stopReason = ev.delta?.stop_reason ?? stopReason;
    }
  }
  if (!stopReason) throw new Error("tutor stream ended without a stop reason");
  return { usage, stopReason, answered };
}

/**
 *   client        `.messages.create(params, options)` resolving to an async
 *                 iterable of Anthropic stream events
 *   corpus        lesson slug -> { title, headings, text }
 *   verifier      `.verify(token)` resolving to the token's claims
 *   store         createTutorStore()
 *   rateFactor    turns provider cost into the price. Its VALUE lives in deployed
 *                 configuration only (rule 6)
 *   trialDailyLimit  free questions the whole site may start per UTC day; 0 turns
 *                 the trial off
 *
 * `stream` is any `{ write(s), end() }`. Resolves when the response is complete.
 */
export function createHandlerCore({
  client,
  corpus,
  verifier,
  store,
  rateFactor,
  trialDailyLimit = 0,
  deadlineMs = REQUEST_DEADLINE_MS,
  heartbeatMs = HEARTBEAT_MS,
}) {
  // A wallet without a usable factor must never charge raw provider cost: that is
  // a rate that differs from every other surface (rule 5), and nothing outside
  // would show it. It refuses everything, and says so once per cold start.
  const factorUsable = Number.isFinite(rateFactor) && rateFactor > 0;
  if (store && !factorUsable) console.error(JSON.stringify({ message: RATE_CARD_INVALID }));
  const configured = Boolean(verifier && store && factorUsable);
  const trialOn = Number.isInteger(trialDailyLimit) && trialDailyLimit > 0;

  /** The verified member, or a refusal. */
  async function memberOf(event) {
    const token = event?.headers?.["x-tutor-auth"];
    if (!token) throw new Refusal("sign_in");
    try {
      const { sub } = await verifier.verify(token);
      if (sub) return sub;
    } catch (e) {
      // Not being able to reach the pool's keys says nothing about the token, and
      // "sign in again" would send the member round in a circle.
      if (e instanceof FetchError) throw new Refusal("unavailable");
    }
    throw new Refusal("sign_in");
  }

  /** What the member may do now, with their balance. */
  async function accountOf(sub) {
    const wallet = await store.readWallet(sub);
    // Free questions are for accounts without a plan, so only those are read.
    const first = entitlement({ ...wallet, trialUsed: TRIAL_QUESTIONS });
    if (first.access === "plan" || first.access === "paused") return { ...wallet, ...first, openTrials: 0 };
    const trial = await store.readTrial(sub);
    return {
      ...wallet,
      ...entitlement({ ...wallet, trialUsed: trial.used, trialOn }),
      openTrials: trial.openHolds,
    };
  }

  /** The body of a status answer: what the panel shows before the first question. */
  const statusOf = ({ access, tier, credits, debt, models, defaultModel, trialLeft }) => ({
    access,
    tier,
    credits,
    creditsOwed: debt,
    models: models.map((id) => ({ id, label: MODEL_LABELS[id] })),
    defaultModel,
    ...(access === "plan" || access === "paused" ? {} : { trialLeft }),
  });

  function chooseModel(account, requested) {
    if (account.access === "paused") throw new Refusal("spending_paused");
    if (account.access === "trial_off") throw new Refusal("trial_off");
    if (account.access === "none") throw new Refusal("trial_used");
    if (requested === undefined || requested === null || requested === "") return account.defaultModel;
    // Refused, never quietly answered by another model: someone who asked for
    // Opus and got Haiku was not served.
    if (!account.models.includes(requested)) throw new Refusal("not_in_plan");
    return requested;
  }

  /** Use one free question. Returns how to finish it. */
  async function holdTrial({ sub, model, requestId, maxOpen }) {
    await store.holdTrial(sub, requestId, {
      max: TRIAL_QUESTIONS,
      maxTries: TRIAL_TRIES_PER_DAY,
      maxOpen,
    });
    const settle = async ({ answered, usage }) => {
      const used = await store.settleTrial(sub, requestId, !answered);
      log({ tutorTrial: true, sub, requestId, model, counted: answered, tokens: readUsage(usage) });
      return {
        credits: 0,
        trialLeft: used === null ? undefined : Math.max(0, TRIAL_QUESTIONS - used),
      };
    };
    // After the member's own count, so someone who has none left cannot use up the
    // day for everybody else.
    let dayOpen = false;
    try {
      dayOpen = await store.takeTrialDay(trialDailyLimit);
    } finally {
      if (!dayOpen) await settle({ answered: false });
    }
    if (!dayOpen) {
      console.warn(JSON.stringify({ tutorTrialDailyLimit: true, limit: trialDailyLimit }));
      throw new Refusal("trial_paused");
    }
    return settle;
  }

  /** Hold the most the answer can cost. Returns how to finish it. */
  async function holdCredits({ sub, model, requestId, inputTokens, maxOpen }) {
    const held = maxCreditsFor(model, {
      inputTokens,
      maxOutputTokens: MAX_OUTPUT_TOKENS[model],
      factor: rateFactor,
    });
    await store.holdCredits(sub, requestId, held, { maxOpen });
    // CREDITS ONLY, never a dollar figure (rule 6), and never the question or the
    // lesson: this is a billing record. A hold with no matching settle is how a
    // process that died shows up; the alarm compares the two counts.
    log({ tutorReserve: true, sub, requestId, model, reservedCredits: held });
    return async ({ answered, usage }) => {
      // A usage report we cannot read prices to zero, which is the right direction
      // (rule 7) and looks exactly like an answer that cost nothing. Say it out
      // loud, or a renamed field is free inference for good.
      if (answered && !readUsage(usage)) {
        console.error(
          JSON.stringify({ message: USAGE_SHAPE_UNRECOGNIZED, model, keys: Object.keys(usage ?? {}) })
        );
      }
      // Real input can pass the character-based estimate. Never charge more than
      // was held.
      const charged = answered
        ? Math.min(creditsForUsage(model, usage, { factor: rateFactor }), held)
        : 0;
      const balance = await store.settleCredits(sub, requestId, held - charged);
      log({
        tutorSettle: true,
        sub,
        requestId,
        model,
        reservedCredits: held,
        chargedCredits: charged,
        refundedCredits: held - charged,
        tokens: readUsage(usage),
      });
      return { credits: charged, balance: balance ?? undefined };
    };
  }

  /**
   * Hold what the question needs: credits, or a free question. Returns the model
   * that will answer and how to finish.
   */
  async function hold({ sub, account, requested, requestId, promptChars }) {
    const model = chooseModel(account, requested);
    // What is open on the other row counts too.
    const trial = () =>
      holdTrial({ sub, model: TRIAL_MODEL, requestId, maxOpen: MAX_OPEN_QUESTIONS - account.openHolds });
    if (!account.charged) return { model, settle: await trial() };
    try {
      const settle = await holdCredits({
        sub,
        model,
        requestId,
        inputTokens: estimateTokens(promptChars),
        maxOpen: MAX_OPEN_QUESTIONS - account.openTrials,
      });
      return { model, settle };
    } catch (short) {
      // A few credits left over must not leave an account worse off than none: its
      // free questions still work. Only for their own model, or when no model was
      // named, since another one must not answer in the place of the one asked for.
      const free = account.trialLeft > 0 && (!requested || requested === TRIAL_MODEL);
      if (!(short instanceof Refusal) || short.code !== "not_enough_credits" || !free) throw short;
      try {
        return { model: TRIAL_MODEL, settle: await trial() };
      } catch (e) {
        // None to be had right now, so the credits are what the member can act on.
        throw e instanceof Refusal && e.code.startsWith("trial_") ? short : e;
      }
    }
  }

  return async (event, stream) => {
    // A member who closes the page makes a write fail. The answer has already been
    // paid for upstream by then, so finish quietly and settle as usual.
    const quietly = (fn) => {
      try {
        fn();
      } catch {
        // nobody is reading
      }
    };
    const heartbeat = setInterval(() => quietly(() => stream.write("\n")), heartbeatMs);
    heartbeat.unref?.();
    const out = {
      write: (text) => {
        clearInterval(heartbeat);
        quietly(() => stream.write(text));
      },
      end: () => quietly(() => stream.end()),
    };
    const refuse = (code, details) =>
      out.write(TUTOR_ERROR_SENTINEL + JSON.stringify({ code, message: TUTOR_CODES[code], ...details }));

    const time = deadline(deadlineMs);
    let settle = null;
    /** Close the hold once. A failure here is logged, never shown: the hold is
     *  still on the row, and the member's next request gives all of it back. */
    const finish = async (result) => {
      if (!settle) return {};
      const run = settle;
      settle = null;
      try {
        return await run(result);
      } catch (e) {
        console.error(JSON.stringify({ tutorRefundFailed: true, name: e?.name, message: e?.message }));
        return {};
      }
    };

    try {
      if (!configured) throw new Refusal("unavailable");
      const sub = await time.race(memberOf(event));

      const body = parseBody(event);
      if (body === BODY_TOO_LARGE) throw new Refusal("too_long");
      if (body.status === true) {
        out.write(JSON.stringify(statusOf(await accountOf(sub))));
        return;
      }

      const slug = typeof body.slug === "string" ? body.slug : "";
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (!slug || !question) throw new Refusal("bad_request");
      // Refused, not cut: a question missing its end gets a wrong answer, charged.
      if (question.length > MAX_QUESTION_CHARS) throw new Refusal("too_long");
      // Own properties only: "__proto__" and "constructor" would otherwise find
      // something and pass for a lesson.
      if (!Object.hasOwn(corpus, slug)) throw new Refusal("unknown_lesson");
      if (body.requestId !== undefined && !REQUEST_ID.test(String(body.requestId))) {
        throw new Refusal("bad_request");
      }
      const requestId = body.requestId === undefined ? randomUUID() : String(body.requestId);

      const account = await accountOf(sub);
      const systemText = buildSystemPrompt(corpus[slug]);
      const held = await hold({
        sub,
        account,
        requested: body.model,
        requestId,
        promptChars: systemText.length + question.length,
      });
      settle = held.settle;
      const { model } = held;

      const { usage, stopReason, answered } = await streamAnswer({
        client,
        model,
        systemText,
        question,
        out,
        time,
      });
      // `refusal` is the provider declining, sometimes part way through; what was
      // written then is not an answer. No text at all is not one either, whatever
      // the reason given.
      if (stopReason === "refusal") throw new Refusal("declined");
      if (!answered) throw new Error(`tutor answer was empty (${stopReason})`);

      const paid = await finish({ answered: true, usage });
      out.write(
        TUTOR_META_SENTINEL +
          JSON.stringify({
            model,
            label: MODEL_LABELS[model],
            cutShort: stopReason === "max_tokens",
            ...paid,
          })
      );
    } catch (err) {
      await finish({ answered: false });
      if (err instanceof Refusal) {
        refuse(err.code, err.details);
      } else {
        // The response is already committed as 200, so neither the status nor the
        // Lambda Errors metric ever shows this. The metric filter reads this line.
        console.error(JSON.stringify({ tutorError: true, name: err?.name, message: err?.message }));
        refuse("failed");
      }
    } finally {
      time.clear();
      clearInterval(heartbeat);
      out.end();
    }
  };
}
