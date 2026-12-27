// Credit metering + model tiering for the "Ask the margin" tutor.
//
// This is the OTHER half of the credit wallet. Quantum Learner's paid value is
// the platform — the AI tutor above all — not QPU time (AWS already sells that).
// So credits buy inference here exactly as they buy hardware runs in lambda/qpu,
// against the same wallet at the same $0.01 peg.
//
// Two things live here, both pure and offline-testable:
//   1. WHO may ask WHAT  (entitlement: the plan's models, a former subscriber's
//      credits, or the free trial)
//   2. WHAT a completed generation costs in credits  (RATES x real token usage)
//
// Pure by construction: no AWS clients, no env reads. index.mjs injects the
// wallet and the Anthropic client. The panel uses the same `entitlement`, so
// what it offers and what the function accepts cannot drift apart.

/** 1 credit = $0.01 = 10,000 micro-dollars — the peg quantum-stripe sells at
 *  (mirrors qpu-core.mjs MICROS_PER_CREDIT and web/src/lib/pricing.ts). */
export const MICROS_PER_CREDIT = 10_000;

// ---- The model roster -------------------------------------------------------
// What each plan can choose. The plans are what the storefront sells, so this
// table IS the product claim: anything a plan does not list, a member on that
// plan cannot select. There is no entry for an account without a plan, on
// purpose. What such an account may do is decided by `entitlement` below.
export const ROSTER = {
  plus: ["haiku-4-5", "sonnet-5"],
  pro: ["haiku-4-5", "sonnet-5", "opus-5", "fable-5"],
};

/** The model a plan's member gets when the request names none: the middle of
 *  the plan's list rather than its most expensive one. */
export const TIER_DEFAULT = {
  plus: "sonnet-5",
  pro: "opus-5",
};

// ---- Who may ask ------------------------------------------------------------

/** The free trial: this many answered questions per account, once, ever, on
 *  TRIAL_MODEL only. It is a counter of its own and never touches the wallet,
 *  so every credit in a wallet is still one somebody paid for. */
export const TRIAL_QUESTIONS = 10;
export const TRIAL_MODEL = "haiku-4-5";

/**
 * How many free questions one account may send in a UTC day, answered or not. A
 * question that gets no answer does not use up one of the ten, but it may have
 * cost us and it counts against the site's day. Without this, one account could
 * repeat a question the model declines until nobody has a free question left.
 */
export const TRIAL_TRIES_PER_DAY = 20;

/**
 * Which plan's models a member WITHOUT a plan may spend remaining credits on.
 *
 * Purchased credits never expire, so ending a plan must not strand them. This is
 * the one place that decides what they still buy. Pro's extra models stay a
 * reason to have Pro. Change it here and nowhere else.
 */
export const MODELS_FOR_CREDITS_WITHOUT_A_PLAN = "plus";

/**
 * What one account may do right now.
 *
 *   access  "plan"      a running plan: its models, charged
 *           "credits"   no plan but credits left: charged, see the constant above
 *           "trial"     no plan, no credits, free questions left: not charged
 *           "trial_off" the same, while the operator has free questions off
 *           "none"      no plan, no credits, trial used up
 *           "paused"    a refund or dispute left a debt: nothing until it is cleared
 *
 * `trialLeft` is how many free questions could be asked now. With "credits" they
 * are for when the balance does not cover a question (tutor-handler.mjs).
 *
 * An unrecognized tier string is treated as no plan, so a garbled wallet row can
 * never unlock a paid model.
 */
export function entitlement({ tier, credits = 0, debt = 0, trialUsed = 0, trialOn = true } = {}) {
  const unused = Math.max(0, TRIAL_QUESTIONS - trialUsed);
  const trialLeft = trialOn ? unused : 0;
  const none = { models: [], defaultModel: null, charged: false, trialLeft };
  if (debt > 0) return { ...none, access: "paused" };
  const plan = Object.hasOwn(ROSTER, tier ?? "") ? tier : null;
  const roster = plan ?? (credits > 0 ? MODELS_FOR_CREDITS_WITHOUT_A_PLAN : null);
  if (roster) {
    return {
      access: plan ? "plan" : "credits",
      models: ROSTER[roster],
      defaultModel: TIER_DEFAULT[roster],
      charged: true,
      trialLeft,
    };
  }
  if (trialLeft > 0) {
    return { access: "trial", models: [TRIAL_MODEL], defaultModel: TRIAL_MODEL, charged: false, trialLeft };
  }
  return { ...none, access: unused > 0 ? "trial_off" : "none" };
}

// ---- Rates ------------------------------------------------------------------
// Micro-dollars per 1,000,000 tokens, input and output.
//
// PROVENANCE. These are Anthropic's published list rates, checked 2026-12-26.
// The provider also returns exact usage with every response, so a charge can be
// checked against both.
//
// This table is COST, not price. The markup that turns it into what a learner
// is charged is read from deployed configuration and never committed (rule 6),
// so nothing here discloses the spread.
//
// sonnet-5 launched at $2/$10 per MTok as an introductory price, with a rise to
// $3/$15 announced for 2026-09-01. Anthropic cancelled the rise and made $2/$10
// the standard price, so that is the figure here. This table held the higher
// one until 2026-12-26; metering was off throughout, so nobody was charged it.
//
// Re-check against the pricing page before metering is switched on, and when a
// model is added:  https://platform.claude.com/docs/en/about-claude/pricing
export const RATES = {
  "haiku-4-5": { in: 1_000_000, out: 5_000_000 },
  "sonnet-5": { in: 2_000_000, out: 10_000_000 },
  "opus-5": { in: 5_000_000, out: 25_000_000 },
  "fable-5": { in: 10_000_000, out: 50_000_000 },
};

/** First-party Anthropic model ids. The handler passes these straight to
 *  `POST /v1/messages`, so a typo is a 404 rather than a silent downgrade.
 *  These are complete as written — never append a date suffix, and never
 *  re-add a Bedrock `us.` / `anthropic.` prefix (the test pins both). */
export const MODEL_IDS = {
  "haiku-4-5": "claude-haiku-4-5",
  "sonnet-5": "claude-sonnet-5",
  "opus-5": "claude-opus-5",
  "fable-5": "claude-fable-5",
};

/**
 * Thinking mode per model — load-bearing for both correctness and cost.
 *
 * `max_tokens` caps thinking AND answer text together, and thinking tokens bill
 * at the OUTPUT rate. A tutor answer is short and grounded in one lesson, so
 * thinking buys little here and costs at the dearest rate on the sheet.
 *
 *   haiku-4-5  predates adaptive thinking — nothing to configure, send nothing.
 *   sonnet-5   accepts {type:"disabled"}.
 *   opus-5     thinks BY DEFAULT (unlike Opus 4.8 — omitting the parameter is
 *              not the same as disabling it). {type:"disabled"} is accepted
 *              only at effort <= high, which is what the handler sends.
 *   fable-5    REJECTS {type:"disabled"} with a 400. Thinking is always on.
 *
 * That last row is why MAX_OUTPUT_TOKENS is not one number.
 */
export const THINKING = {
  "haiku-4-5": "unsupported",
  "sonnet-5": "disabled",
  "opus-5": "disabled",
  "fable-5": "adaptive",
};

/**
 * `output_config.effort` per model, or null to omit it.
 *
 * Haiku 4.5 predates the effort parameter and REJECTS it, so the other models'
 * effort hint must never leak onto it. Low effort suits the job everywhere it
 * is accepted: one short answer grounded in one lesson.
 *
 * It is also what keeps disabled thinking legal on opus-5, which accepts
 * {type:"disabled"} only at effort <= high.
 */
export const EFFORT = {
  "haiku-4-5": null,
  "sonnet-5": "low",
  "opus-5": "low",
  "fable-5": "low",
};

/**
 * The model-specific half of the request body.
 *
 * Every knob here is a 400 on at least one roster model, which is why it is a
 * lookup rather than a branch. Note what is absent and must stay absent:
 * `temperature`, `top_p`, `top_k` and `budget_tokens` are all rejected on the
 * 4.7-and-later models. The Bedrock-era handler sent `temperature: 0.2`, which
 * would have failed every paid model on the first request.
 */
export function modelRequestOptions(model) {
  const options = {};
  if (THINKING[model] === "disabled") options.thinking = { type: "disabled" };
  if (EFFORT[model]) options.output_config = { effort: EFFORT[model] };
  return options;
}

/**
 * The output ceiling per model, and therefore what the pre-flight reserve is
 * sized against.
 *
 * 800 is the answer-length budget the tutor was built around and is plenty for
 * every model that answers without thinking. fable-5 cannot be told not to
 * think, so 800 would be consumed reasoning and return a truncated answer — or
 * an empty one. It gets room for the reasoning it is going to do regardless.
 *
 * This ceiling is a money control, not just a length control: the settle path
 * caps the charge at the reserve, so any output beyond what the reserve assumed
 * is absorbed by the platform rather than billed. Raising a ceiling here without
 * the reserve following it re-opens exactly that hole.
 */
export const MAX_OUTPUT_TOKENS = {
  "haiku-4-5": 800,
  "sonnet-5": 800,
  "opus-5": 800,
  "fable-5": 4_000,
};

/** Human labels for the UI — single-sourced so the picker and the pricing page
 *  cannot drift from what the server will actually invoke. */
export const MODEL_LABELS = {
  "haiku-4-5": "Claude Haiku 4.5",
  "sonnet-5": "Claude Sonnet 5",
  "opus-5": "Claude Opus 5",
  "fable-5": "Claude Fable 5",
};

/**
 * Prompt-cache price multipliers, applied to the model's INPUT rate.
 *
 * From Anthropic's published price sheet, for the four models in this file: a
 * read at 0.1x the input rate, a 5-minute-TTL write at 1.25x. Newer models price
 * reads differently, so adding one means making these per model. (A 1-hour TTL
 * write is 2x. This handler does not set `ttl`, so it gets the 5-minute
 * default; adding an hour TTL means changing the write multiplier with it.)
 *
 * Note a cache WRITE costs MORE than sending the same tokens uncached. Caching is a net
 * win across a lesson's questions, but the first one is dearer than it used to be.
 */
export const CACHE_READ_MULTIPLIER = 0.1;
export const CACHE_WRITE_MULTIPLIER = 1.25;

/** Logged by the handler when `readUsage` cannot read a usage report, so the
 *  condition alarms instead of quietly metering nothing. Pinned string: a
 *  CloudWatch metric filter matches it, exactly as the billing Lambda's
 *  SIGNATURE_REJECTED does. */
export const USAGE_SHAPE_UNRECOGNIZED = "tutor-billing: usage report shape unrecognized; charged 0";

/**
 * Normalize one provider usage report, or return `null` if it cannot be read.
 *
 * Anthropic reports `input_tokens` / `output_tokens` / `cache_read_input_tokens` /
 * `cache_creation_input_tokens` — note the last is "creation", not "write".
 *
 * Returning null rather than zeroes is the point. Amazon Bedrock spelled all
 * four in camelCase, so an un-migrated caller would miss every field, price the
 * generation at 0 credits, and report success — metering that bills nothing,
 * forever, with no error anywhere. Charging 0 is still the fallback (rule 7,
 * fail toward undercharging), but the handler logs USAGE_SHAPE_UNRECOGNIZED so
 * it is an alarm rather than a silence.
 *
 * `input_tokens` is the UNCACHED REMAINDER, not the full prompt — verified
 * against the live service: a 5,545-token system prompt reported 14 uncached
 * input tokens with 5,529 read from cache. Billing only that field would stop
 * charging for ~99.7% of the prompt the moment caching was switched on, so the
 * cache legs are priced explicitly below or caching becomes a giveaway.
 */
export function readUsage(usage) {
  if (!usage || typeof usage !== "object") return null;
  // Both are always present on a real report; requiring them is what rejects a
  // Bedrock-shaped object instead of silently reading it as all-zeroes.
  if (!("input_tokens" in usage) || !("output_tokens" in usage)) return null;
  const out = {
    input: Number(usage.input_tokens ?? 0),
    output: Number(usage.output_tokens ?? 0),
    cacheRead: Number(usage.cache_read_input_tokens ?? 0),
    cacheWrite: Number(usage.cache_creation_input_tokens ?? 0),
  };
  // A garbled field voids the whole report rather than part of a charge.
  return Object.values(out).every(Number.isFinite) ? out : null;
}

/** Pinned throw message: a metered pricing call without a usable factor is a
 *  bug in the CALLER (the composition root gates on the deployed config), and
 *  it must fail loudly — raw provider cost is a rate that differs from every
 *  other surface (rule 5), and defaulting to it would be invisible. */
export const RATE_FACTOR_REQUIRED =
  "tutor-billing: rate factor missing or invalid; metered pricing refused";

/**
 * Credits owed for one completed generation, from the REAL token usage the
 * provider reports — never an estimate, and never the request's `max_tokens`.
 * Rounded UP to a whole credit so a fraction of a cent is never dispensed free;
 * a generation that reports zero usage costs zero. Every model is charged,
 * Haiku included. A trial question is not priced at all: it has its own counter.
 *
 * `factor` converts provider cost into what the learner is charged. It is
 * REQUIRED, and its value lives in DEPLOYED CONFIGURATION
 * only (rule 6): index.mjs reads it from the environment and injects it here.
 * This module stays pure — no env reads, no imports — because it is copied
 * verbatim into the public web bundle (see the kernel-purity guard).
 * The factor multiplies the micro-dollar cost BEFORE the ceil: ceiling first
 * and scaling second would multiply the up-to-one-credit round-up by the
 * factor — an overcharge (rule 7). Scale first, so the single round-up stays
 * at most one credit regardless of the factor.
 */
export function creditsForUsage(model, usage, { factor } = {}) {
  if (!Number.isFinite(factor) || factor <= 0) throw new TypeError(RATE_FACTOR_REQUIRED);
  const rate = RATES[model];
  if (!rate) return 0; // unpriced model: never charge for what we can't price
  const u = readUsage(usage);
  if (!u) return 0; // unreadable report: charge nothing, and let the caller alarm
  const micros =
    (u.input * rate.in +
      u.output * rate.out +
      u.cacheRead * rate.in * CACHE_READ_MULTIPLIER +
      u.cacheWrite * rate.in * CACHE_WRITE_MULTIPLIER) /
    1_000_000;
  return Math.ceil((micros * factor) / MICROS_PER_CREDIT);
}

/** Conservative char→token estimate for the pre-flight reserve. English prose
 *  runs ~4 chars/token; dividing by 3 over-estimates by ~25%, which is the
 *  right direction — the reserve is refunded down to real usage after the
 *  stream, so an over-estimate costs nothing, while an under-estimate would
 *  let a generation start that the wallet cannot cover. */
export function estimateTokens(chars) {
  return Math.ceil(chars / 3) + 64; // +64 for message/role framing overhead
}

/**
 * The most a single generation can cost, used as the PRE-FLIGHT balance check:
 * we cannot know real usage until after the stream, so we refuse to start a
 * generation the wallet could not cover in the worst case. Worst case is the
 * full system prompt in and `maxTokens` out.
 *
 * This is deliberately conservative — it can refuse a request whose actual cost
 * would have fit. The alternative (start, then discover the wallet is short)
 * means either eating the cost or clawing back credits after delivering an
 * answer, and silently delivering something the learner cannot pay for is the
 * dishonesty this whole subsystem exists to avoid.
 *
 * Pass MAX_OUTPUT_TOKENS[model] as `maxOutputTokens`, not a shared constant.
 * Thinking bills as output, so on fable-5 — which cannot be told not to think —
 * the ceiling and therefore the reserve are several times the others'.
 */
export function maxCreditsFor(model, { inputTokens, maxOutputTokens, factor }) {
  // The worst case is a cache WRITE, not an uncached send: writing the prefix bills at
  // CACHE_WRITE_MULTIPLIER x the input rate. Reserving the uncached figure would
  // under-reserve on precisely the first question of every lesson — the one that writes
  // the cache — and the settle path caps the charge at the reserve, so the shortfall
  // would be silently absorbed rather than billed.
  //
  // The factor rides the same delegation: reserve and settle scale through ONE
  // expression (creditsForUsage), so they can never drift apart — a factor
  // applied to one leg but not the other silently under-bills or mints credits.
  return creditsForUsage(
    model,
    {
      input_tokens: 0,
      output_tokens: maxOutputTokens,
      cache_creation_input_tokens: inputTokens,
    },
    { factor },
  );
}
