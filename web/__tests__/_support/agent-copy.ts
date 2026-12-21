/**
 * Rule R3 and the copy-honesty lists, for the agent files and the /agents page.
 * Not a suite (jest ignores _support); imported by the tests that read them.
 */
import { undeliverableClaimHits } from "./undeliverable-claims";
import { bannedClaimHits } from "./changelog-ban-list";

const ALLOWED_ADDRESSES = new Set(["info@quantumdev.io", "support@quantumdev.io"]);

/** Every R3 breach in a text: model ids, account-like numbers, other addresses, the retired domain. */
export function r3Hits(text: string, label: string): string[] {
  const hits: string[] = [];
  const model = text.match(/claude-|haiku|sonnet|opus|gpt-|gemini/i);
  if (model) hits.push(`[${label}] names a model: "${model[0]}"`);
  const account = text.match(/(?<![\d.])\d{12}(?![\d.])/);
  if (account) hits.push(`[${label}] carries a 12-digit number: ${account[0]}`);
  for (const m of text.matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g)) {
    if (!ALLOWED_ADDRESSES.has(m[0])) hits.push(`[${label}] names an address: ${m[0]}`);
  }
  if (/quantumlearner\.dev|altivum/i.test(text)) hits.push(`[${label}] names a retired domain`);
  if (/markup|margin|acct_/i.test(text)) hits.push(`[${label}] touches pricing internals`);
  return hits;
}

/** The ban lists over a text that should advertise nothing that is off. */
export function claimHits(text: string, label: string): string[] {
  return [...undeliverableClaimHits(text, label), ...bannedClaimHits(text, label)];
}
