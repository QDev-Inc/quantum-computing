/**
 * THE single source of truth for the "Ask the margin" lesson tutor's grounding
 * and prompt logic: reduce a GUIDE to grounding text, extract its headings, and
 * build the strict Socratic, curriculum-only system prompt.
 *
 * Dependency-free ESM. It lives under lambda/tutor/ specifically so `sam build`
 * (default Node builder, CodeUri: ./) bundles it into the deploy artifact.
 * Three consumers import it directly and natively (all plain Node ESM):
 *   - lambda/tutor/index.mjs           via "./tutor-core.mjs"
 *   - lambda/tutor/deploy-check.mjs    via "./tutor-core.mjs"      (freshness gate)
 *   - scripts/build_tutor_corpus.mjs   via "../lambda/tutor/tutor-core.mjs"
 * The web app does NOT import this .mjs at runtime — ts-jest's transform only
 * matches .tsx?, so a direct cross-boundary .mjs import breaks the Jest suite.
 * Instead a prebuild step (web `gen:tutor-core`) copies this file into the
 * gitignored web/src/lib/tutor-core.generated.ts, which web/src/lib/tutor.ts
 * re-exports. There is no manual "keep in sync" — this is the only copy.
 */

/**
 * Per-section grounding text is capped so the prompt stays bounded.
 *
 * Sized to clear the whole curriculum with headroom: the largest GUIDE
 * (02-hardware, with its applied task) reduces to ~24.8k chars, so 28k keeps
 * every lesson whole and leaves room for an applied task in each of the others.
 * It was once 12k, which silently discarded 20% of the corpus — including 43%
 * of the chemistry lesson and 26 of its headings across all seven sections — and
 * because the prompt orders the model to answer ONLY from the text below, a
 * learner asking about a truncated back half was told it is outside the lesson.
 * The truncate-on-paragraph-boundary cut and the heading filter below stay as
 * the backstop for a future runaway GUIDE, and the corpus build now fails loudly
 * rather than warning past it (see scripts/build_tutor_corpus.mjs).
 */
export const SECTION_CHAR_CAP = 28_000;

/**
 * In-band failure marker the streaming endpoint writes when it refuses or fails.
 * The response is already committed as HTTP 200 (streaming starts before the
 * model call), so the status can't signal failure. The client scans for this
 * sentinel; what follows it is one JSON object, { code, message }, with a code
 * from TUTOR_CODES, and `needed` with not_enough_credits. The exact delimited token never occurs in tutor prose.
 */
export const TUTOR_ERROR_SENTINEL = "<<TUTOR-STREAM-ERROR>>";

/**
 * In-band trailer marker. After every finished answer the handler appends this
 * sentinel and one JSON object:
 *   { model, label, credits, cutShort, balance? , trialLeft? }
 * `credits` is what the answer cost, `cutShort` says it stopped at the length
 * limit, `balance` is the wallet after the charge, and `trialLeft` is how many
 * free questions remain (trial answers only).
 */
export const TUTOR_META_SENTINEL = "<<TUTOR-META>>";

/**
 * Every code a refusal or failure can carry, and the English text sent with it.
 * The codes are a public contract (docs/agent-access.md): the panel and other
 * clients choose what to say and where to link from the code, never from the
 * text. Add to this list; never rename or reuse an entry. Whatever the code,
 * nothing was charged and no trial question was used.
 */
export const TUTOR_CODES = {
  sign_in: "Sign in with a QDEV account to use the tutor. If you were signed in, the session may have ended.",
  not_in_plan: "Your plan does not include that model.",
  not_enough_credits:
    "The balance has to cover the longest answer this model could give before it starts, and it does not. `needed` is how many credits that is. Only the real length is charged.",
  spending_paused:
    "Spending is paused because a refund or a payment dispute left credits owed. Credits you buy clear what is owed first.",
  trial_used: "The free questions on this account are used up. A plan is needed to keep asking.",
  trial_day_limit:
    "This account sent too many free questions today, counting the ones that got no answer. Try again after midnight UTC.",
  trial_off: "Free questions are not available right now. The ones left on this account are not lost.",
  trial_paused: "The tutor's free questions are used up for today. Try again tomorrow.",
  rate_limited: "Too many questions at once. Wait for the last answer, then ask again.",
  duplicate: "This question was already sent, so it was not asked twice.",
  unavailable: "The tutor is not available right now.",
  unknown_lesson: "The tutor has no text for that lesson, so it cannot answer from it.",
  bad_request: "The request needs a lesson and a question.",
  too_long: "That question is too long. Shorten it and ask again.",
  declined: "The tutor declined to answer that question. Try asking it another way.",
  failed: "The tutor could not finish that answer. Ask again.",
};

/**
 * Longest question the handler will accept. Single-sourced here because both
 * runtimes need it: the panel's textarea caps at it, so a long paste is stopped at
 * the keyboard, and the handler refuses anything longer. It also keeps any question well under the handler's 16 KiB body
 * limit.
 */
export const MAX_QUESTION_CHARS = 2000;

/**
 * Sentinels for spans that must survive the Markdown passes byte-for-byte. NUL
 * never appears in curriculum Markdown, so a parked span can never be confused
 * with prose, and neither sentinel contains a character any pass below matches.
 */
const CODE_SENTINEL = (i) => `\u0000c${i}\u0000`;
const CODE_SENTINEL_RE = /\u0000c(\d+)\u0000/g;
const DOLLAR_SENTINEL = "\u0000d\u0000";
const DOLLAR_SENTINEL_RE = /\u0000d\u0000/g;

/**
 * True when a `$…$` span is really inline math rather than two prose currency
 * figures that happen to sit on one line. `$…$` is ambiguous in a curriculum
 * that prices QPU shots in dollars: a blind unwrap turns
 * "$0.30) plus per shot (e.g. $0.08 on IonQ)" into "0.30) plus … 0.08", stripping
 * the denomination from the exact numbers the prompt forbids the model to invent.
 * Math is anything carrying a LaTeX signal, or not opening on a digit, or with no
 * inner whitespace — which keeps `$2^n$`, `$H$`, `$-1.137$` and `$0.74$` unwrapping
 * while leaving a run of prose between two prices alone.
 */
function isInlineMath(body) {
  return /[\\^_{}]/.test(body) || !/^[\d.,]/.test(body) || !/\s/.test(body);
}

/**
 * Reduce a GUIDE's Markdown to plain grounding prose: drop fenced blocks (widget
 * JSON and code — both noise for conceptual Q&A), unwrap inline code, strip math
 * delimiters, links, and Markdown marks, then collapse whitespace and cap length.
 * When over the cap, truncate on a paragraph boundary so a lesson is never cut
 * mid-sentence.
 *
 * Order matters: inline code and escaped currency are parked behind sentinels
 * before any mark-stripping pass runs, and restored only once they are all done.
 * The prompt's strongest guardrail forbids the model from guessing Braket or
 * PennyLane method names, so an identifier that reaches it corrupted is worse
 * than one that never reaches it at all.
 */
export function stripGuideForTutor(markdown, cap = SECTION_CHAR_CAP) {
  let t = markdown;
  // Fenced blocks (widgets + code), by line: a quiz's JSON can hold ``` inside a
  // string (an applied task's full reply), and that must not end the block.
  t = t.replace(/^([ \t>]*)(`{3,})[^\n]*\n[\s\S]*?^[ \t>]*\2[ \t]*$/gm, " ");
  t = t.replace(/\$\$[\s\S]*?\$\$/g, " "); // block math

  // Park inline code FIRST. Its contents are API names — `n_qubits`,
  // `circuit.state_vector()`, `optimizer.step_and_cost` — and every underscore,
  // asterisk and dollar inside one has to reach the model exactly as the API
  // spells it. Unwrapping code to bare prose before the emphasis pass is what
  // used to produce `circuit.statevector()` and `logmetric`.
  const code = [];
  t = t.replace(/`([^`]+)`/g, (_m, inner) => CODE_SENTINEL(code.push(inner) - 1));
  // Park escaped currency (`\$0.30`) so the inline-math pass cannot pair it and
  // so the backslash never survives into the text as a stray `\0.30`.
  t = t.replace(/\\\$/g, DOLLAR_SENTINEL);

  t = t.replace(/\$([^$\n]+)\$/g, (m, body) => (isInlineMath(body) ? body : m)); // inline math -> contents
  t = t.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1"); // links / images -> label
  t = t.replace(/^#{1,6}\s+/gm, ""); // heading marks
  t = t.replace(/^>\s?/gm, ""); // blockquote marks
  // Emphasis: unwrap PAIRED delimiters that sit on a word boundary, the way a
  // Markdown renderer reads them. A blanket `[*_]{1,3}` character delete instead
  // eats every operator and identifier separator in the prose — `2*n` became
  // `2n`, `e^(-i*gamma*C)` became `e^(-igammaC)` and `state_vector` became
  // `statevector`. The boundary guards are what keep an intra-word mark
  // (a multiplication sign, a snake_case name) from being read as a delimiter.
  t = t.replace(/(?<!\w)\*\*\*([^*]+)\*\*\*(?!\w)/g, "$1");
  t = t.replace(/(?<!\w)\*\*([^*]+)\*\*(?!\w)/g, "$1");
  t = t.replace(/(?<!\w)\*([^*\n]+)\*(?!\w)/g, "$1");
  t = t.replace(/(?<!\w)(_{1,3})([^_\n]+)\1(?!\w)/g, "$2");

  // Restore the parked spans now that every mark-stripping pass has run. Both
  // use replacer functions so a `$` inside an identifier is never read as a
  // replacement pattern.
  t = t.replace(DOLLAR_SENTINEL_RE, () => "$");
  t = t.replace(CODE_SENTINEL_RE, (_m, i) => code[Number(i)]);

  t = t.replace(/\n{3,}/g, "\n\n").trim(); // collapse blank lines
  if (t.length <= cap) return t;
  // Cut on the last paragraph break within the window so the text ends on a
  // section boundary rather than mid-sentence; fall back to the hard cap if the
  // only break is in the first half.
  const slice = t.slice(0, cap);
  const lastBreak = slice.lastIndexOf("\n\n");
  return (lastBreak > cap / 2 ? slice.slice(0, lastBreak) : slice).trimEnd();
}

/** Section H2/H3 headings, in order — used for "grounded in" citations. */
export function extractSectionHeadings(markdown) {
  const out = [];
  for (const line of markdown.split("\n")) {
    const m = /^(#{2,3})\s+(.+?)\s*$/.exec(line);
    if (m) out.push(m[2].trim());
  }
  return out;
}

/**
 * Build one corpus entry from a GUIDE's Markdown — the per-section logic shared by
 * the corpus builder (`scripts/build_tutor_corpus.mjs`) and the deploy preflight
 * (`lambda/tutor/deploy-check.mjs`), so a freshness check rebuilds with the exact
 * same logic that wrote the file. Title is the first H1, falling back to
 * ``fallbackTitle``. Only headings whose text survived truncation are advertised,
 * so the grounding prompt never claims to cover a section it has no text for.
 *
 * Returns ``{ entry: {title, headings, text}, fullLength, truncated, droppedHeadings }``.
 */
export function buildCorpusEntry(markdown, { fallbackTitle = "" } = {}) {
  const title = (markdown.match(/^#\s+(.+)$/m)?.[1] ?? fallbackTitle).trim();
  const text = stripGuideForTutor(markdown);
  const fullLength = stripGuideForTutor(markdown, Infinity).length;
  const allHeadings = extractSectionHeadings(markdown);
  const headings = allHeadings.filter((h) => text.includes(h));
  return {
    entry: { title, headings, text },
    fullLength,
    truncated: fullLength > text.length,
    droppedHeadings: allHeadings.length - headings.length,
  };
}

/**
 * The strict system prompt. The guardrail clauses are the whole point of the
 * feature, so the tests assert their presence: answer only from this lesson,
 * never invent Braket/PennyLane/Qiskit APIs, prefer a guiding question first, and
 * never hand over an exercise's solution. That last rule is fixed text, the same
 * for every request, so the cached prompt prefix is unchanged by it. It exists
 * because learners given an unrestricted AI tutor practise better and then test
 * worse; a tutor limited to hints avoids most of that (Bastani et al., 2024,
 * "Generative AI Can Harm Learning").
 */
export function buildSystemPrompt(section) {
  const headings = section.headings?.length
    ? `\nThe lesson covers these sections: ${section.headings.join("; ")}.`
    : "";
  return [
    `You are a tutor embedded in a single lesson of an Amazon Braket quantum-computing curriculum.`,
    `The lesson is titled "${section.title}".${headings}`,
    ``,
    `RULES:`,
    `- Answer ONLY using the lesson text provided below. If the question is outside this lesson, say so plainly and point the learner back to the relevant part of the curriculum.`,
    `- NEVER invent or guess Amazon Braket, PennyLane, or Qiskit APIs, method names, parameters, prices, or numbers. If you are not certain from the lesson text, say you are not sure.`,
    `- Prefer asking ONE short guiding question before giving the full answer (Socratic tutoring), then answer if the learner is still stuck.`,
    `- EXERCISES: when the learner is working on an exercise, challenge, quiz, check or applied task (the request in a "Put it to work" section) from the lesson or its notebook, NEVER give the solution: no finished code, no final value, no choice to pick, even if they ask for it directly or say they are stuck. Help in steps instead: first point to the idea from the lesson that applies, then outline an approach, then look at their own attempt and say where it goes wrong. Explaining a concept, or a worked example the lesson itself shows, is always fine.`,
    `- Be concise and concrete. Use the lesson's own notation. Do not use emojis.`,
    `- Reply in plain prose. No Markdown formatting (no asterisks, hashes, backticks or bullet markers) and no LaTeX delimiters — your answer is rendered as plain text, so any marker character is read literally by the learner.`,
    ``,
    `LESSON TEXT:`,
    section.text,
  ].join("\n");
}
