# Pricing — technical cost drivers

Engineering notes behind the monetization rules in `CLAUDE.md`. This file covers **what
drives cost and how to measure it**. Commercial terms — markup, per-credit cost, margin,
breakeven — are deliberately **not** in this repository, which is public. They live in the
founder's private notes.

## Where the numbers live

| Fact | Source of truth |
|---|---|
| Tier prices, monthly grants, published hardware/tutor rates | `web/src/lib/pricing.ts` |
| Credits granted per purchase (server-side) | `CATALOG` in `lambda/stripe/catalog.mjs` |
| Braket provider list rates | `lib/utils/cost.py` → `PRICING` (parity-locked to `cost.json` / `cost.ts`) |
| QPU debit rates, day cap, shot ceiling | `lambda/qpu/qpu-core.mjs` |
| Which plan has which tutor model, provider prices per model, credits per answer | `lambda/tutor/tutor-billing.mjs` |

Published prices in `pricing.ts` are **pre-marked-up literals**. Never add a markup constant,
cost basis, or margin calculation to this repo — `web/__tests__/lib/pricing.test.ts` asserts
only that published rates cover provider list rates, which is the strongest claim that can
be made publicly without disclosing the spread.

## What a tutor question costs

The tutor calls Anthropic's own API, so its cost basis is Anthropic's published price
list: https://platform.claude.com/docs/en/about-claude/pricing. `RATES` in
`tutor-billing.mjs` holds the prices of the four models in use, per million input and
output tokens, with the date they were last checked. They are not repeated here.

Every response reports exactly how many tokens it used. The charge is worked out from
that report, not from an estimate, so the bill and the wallet can be compared question
by question.

Three things to know when a price or a model changes:

- **Cached input has its own prices.** Reading cached input costs a tenth of the input
  price for these four models, and writing it costs a quarter more than sending it
  plain (the five-minute cache, which is the one in use). Newer Claude models price
  cache reads differently, so adding one means a rate per model instead of one
  multiplier.
- **Thinking is billed as output.** Sonnet and Opus run with thinking off and Haiku
  does not have it. Fable cannot turn it off, so its answers get a higher token limit
  and cost more than their length suggests.
- **A price can be announced and then not happen.** Sonnet's introductory price was due
  to rise on 2026-09-01 and became the standard price instead. The table here held the
  higher one until 2026-12-26. Nobody was charged it, because metering was off.

## Tutor cost is input-dominated

Each question sends the **entire lesson text** along with it, while the answer has a low
limit (`MAX_OUTPUT_TOKENS`, per model). Input therefore outweighs output on most
questions, and the cheapest model is not as cheap as it looks. It is easy to miss,
because intuition says the answer is the expensive part.

- **Prompt caching is on, and it is not optional.** The lesson text is the same for every
  question about a lesson, so it is marked for caching. The first question about a
  lesson writes the cache; the ones after it, within five minutes, read it.
- **Each model caches only above a minimum length,** and the minimum does not follow the
  price. Below it the request works and simply does not cache, with no error. Haiku's is
  the highest, so short lessons do not cache there. `lambda/tutor/probe-tokens.mjs`
  lists which lessons cache on which models.
- **Never let the lesson part of the prompt vary by request.** A date, a member id or
  anything about the question placed before the lesson text stops all caching, with no
  visible sign.

## The "typical credits per question"

`TUTOR_RATES` in `web/src/lib/pricing.ts` publishes one figure per model. The charge is
always worked out from the real answer; the figure is there so a member can choose.
`scripts/pricing/tutor-rates.mjs` works the figures out from logged answers and the
private rate factor. Run it before metering is switched on, and whenever a model, a
provider price or the factor changes. A person copies the result into `pricing.ts`.

## Why subscribe rather than top up

The question this file used to leave open was whether a plan is worth more than the same
money in top-ups. It is, for two reasons that exist in code: top-ups are sold only to
members with a plan (`lambda/stripe`), and the plan decides which models the tutor
offers (`ROSTER` in `tutor-billing.mjs`), so Opus and Fable need Pro. A member who
cancels keeps their purchased credits and spends them on the Plus models.
