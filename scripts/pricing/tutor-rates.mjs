// The "typical credits per question" figures for the pricing page, worked out from
// real answers and the private rate factor. Prints them and writes nothing.
//
// Run it before metering is switched on, and whenever a model, a provider price or
// the factor changes. Then a person copies the figures into TUTOR_RATES in
// web/src/lib/pricing.ts.
//
//   aws logs filter-log-events --log-group-name /aws/lambda/quantum-tutor \
//     --filter-pattern '?tutorSettle ?tutorTrial' --query 'events[].message' --output text \
//     --region us-east-2 --profile "$QL_AWS_PROFILE" > <a file outside the repository>
//   read -rs TUTOR_RATE_FACTOR && export TUTOR_RATE_FACTOR
//   node scripts/pricing/tutor-rates.mjs <that file>
//   unset TUTOR_RATE_FACTOR
//
// The factor is the one in the rate card secret. It comes from the environment only,
// so it reaches no command line, and nothing here prints it (CLAUDE.md, rule 6). The
// log lines carry token counts and credits, never a question or an answer.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MODEL_LABELS, RATES, creditsForUsage } from "../../lambda/tutor/tutor-billing.mjs";

/** Fewer answers than this say nothing about a typical one. */
export const ENOUGH_ANSWERS = 10;

/** The token counts of every finished answer in a log export, by model. */
export function answersIn(text) {
  const found = Object.fromEntries(Object.keys(RATES).map((model) => [model, []]));
  for (const [json] of text.matchAll(/\{"tutor(?:Settle|Trial)":true.*?"tokens":(?:null|\{[^}]*\})\}/g)) {
    const { model, tokens, counted, chargedCredits } = JSON.parse(json);
    if (!Object.hasOwn(found, model) || !tokens || !(counted || chargedCredits > 0)) continue;
    found[model].push(tokens);
  }
  return found;
}

/** The middle answer's price in credits, or null when there are too few. */
export function typicalCredits(model, answers, factor) {
  if (answers.length < ENOUGH_ANSWERS) return null;
  const prices = answers
    .map((t) =>
      creditsForUsage(
        model,
        {
          input_tokens: t.input,
          output_tokens: t.output,
          cache_read_input_tokens: t.cacheRead,
          cache_creation_input_tokens: t.cacheWrite,
        },
        { factor },
      ),
    )
    .sort((a, b) => a - b);
  // With an even count, the higher of the middle two: never advertise the lower.
  return prices[Math.floor(prices.length / 2)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const factor = Number(process.env.TUTOR_RATE_FACTOR);
  const file = process.argv[2];
  if (!file || !Number.isFinite(factor) || factor <= 0) {
    console.error("usage: TUTOR_RATE_FACTOR from the environment, and a file of tutor log lines. See the top of this file.");
    process.exit(2);
  }
  const found = answersIn(readFileSync(file, "utf8"));
  let missing = false;
  for (const [model, answers] of Object.entries(found)) {
    const credits = typicalCredits(model, answers, factor);
    missing ||= credits === null;
    console.log(`${MODEL_LABELS[model]}: ${credits ?? `not enough answers (${answers.length} of ${ENOUGH_ANSWERS})`}`);
  }
  process.exit(missing ? 1 : 0);
}
