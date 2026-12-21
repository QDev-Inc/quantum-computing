/**
 * Rule R3 and the copy-honesty lists, for the agent files and the /agents page.
 * Not a suite (jest ignores _support); imported by the tests that read them.
 */
import { undeliverableClaimHits } from "./undeliverable-claims";
import { bannedClaimHits, firstAffirmativeMatch } from "./changelog-ban-list";
import { UNAVAILABLE, type Unavailable } from "@/lib/agent/availability";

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

/**
 * Offers of the four backends the undeliverable-claims and changelog lists do
 * not cover (those two hold billing and hardware): accounts, sync, the tutor
 * and reminder emails, in both languages. A match counts only when nothing in
 * its clause before it negates it (firstAffirmativeMatch), so "Progress does
 * not sync between devices" passes and "Sign in to sync your progress" fails.
 */
export const OFF_BACKEND_CLAIMS: Record<Exclude<Unavailable, "billing" | "hardware">, readonly RegExp[]> = {
  auth: [
    /\b(?:sign[- ]?(?:in|up)|log[- ]?in|create (?:an?|your) (?:free )?account|register for)\b/i,
    /\b(?:inicia(?:r)? sesión|regístrate|registrarte|crea(?:r)? (?:una|tu) cuenta)\b/i,
  ],
  sync: [
    /\bsync(?:s|ed|ing|hroni[sz]e[sd]?)?\b[^.;]{0,40}\b(?:progress|devices?)\b|\bacross (?:your |all )?(?:devices|browsers)\b/i,
    /\bsincroniz\w*|\bentre (?:tus |todos (?:tus |los )?)?dispositivos\b/i,
  ],
  tutor: [
    /\bask(?:ing)? (?:the |an |our )?(?:AI |lesson )?tutor\b|\btutor (?:answers|will answer|can answer)\b/i,
    /\b(?:pregunta(?:r|le)?|pregúntale) al tutor\b|\bel tutor (?:responde|contesta)\b/i,
  ],
  reviewEmails: [
    /\b(?:reminder|review) e-?mails?\b|\be-?mail reminders?\b/i,
    /\bcorreos? (?:electrónicos? )?de (?:recordatorio|repaso)\b|\brecordatorios? por correo\b/i,
  ],
};

/** Every affirmative offer of a backend in `off` that `text` makes. */
export function offBackendHits(text: string, label: string, off: readonly Unavailable[] = UNAVAILABLE): string[] {
  return (Object.keys(OFF_BACKEND_CLAIMS) as Array<keyof typeof OFF_BACKEND_CLAIMS>)
    .filter((k) => off.includes(k))
    .flatMap((k) =>
      OFF_BACKEND_CLAIMS[k].flatMap((pattern) => {
        const hit = firstAffirmativeMatch(text, pattern);
        return hit ? [`[${label}] offers ${k}, which is off: "${hit}"`] : [];
      }),
    );
}

/** The ban lists over a text that should advertise nothing that is off. */
export function claimHits(text: string, label: string, off: readonly Unavailable[] = UNAVAILABLE): string[] {
  return [...undeliverableClaimHits(text, label), ...bannedClaimHits(text, label), ...offBackendHits(text, label, off)];
}
