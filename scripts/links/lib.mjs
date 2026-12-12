// Pure helpers for the outside-link checker. No network here, so the rules
// can be tested offline (scripts/links/lib.test.mjs).

/** Every http(s) link in a markdown document, outside fenced code. */
export function extractLinks(markdown) {
  const prose = markdown.replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
  const found = new Set();
  // [text](url) and [text](url "title"), then bare <url> autolinks.
  for (const m of prose.matchAll(/\]\((https?:\/\/[^\s)]+)(?:\s+"[^"]*")?\)/g)) found.add(m[1]);
  for (const m of prose.matchAll(/<(https?:\/\/[^\s>]+)>/g)) found.add(m[1]);
  return [...found];
}

/**
 * What a response means for a reader who clicks the link.
 *
 *   ok          the page is there
 *   dead        the page is gone: fail the run
 *   unverified  the host would not tell a script (it blocks or throttles
 *               automated requests, or it had a bad moment): report it, but a
 *               person in a browser very likely gets the page
 */
export function classify(status) {
  if (status >= 200 && status < 400) return "ok";
  if (status === 404 || status === 410) return "dead";
  return "unverified";
}

/** A network-level failure: only "no such host" proves the link is dead. */
export function classifyError(code) {
  return code === "ENOTFOUND" || code === "EAI_NONAME" ? "dead" : "unverified";
}

/** Group results for the report: dead first, then unverified, each sorted. */
export function summarize(results) {
  const by = (verdict) =>
    results.filter((r) => r.verdict === verdict).sort((a, b) => a.url.localeCompare(b.url));
  return { ok: by("ok"), dead: by("dead"), unverified: by("unverified") };
}
