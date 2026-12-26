// The sign-in deadlock, and why this module exists.
//
// Amplify v6 keeps its OAuth HANDSHAKE state — the in-flight flag, the PKCE
// verifier and the CSRF state — in `localStorage`: `oAuthStore` is constructed
// as `new DefaultOAuthStore(defaultStorage)` and nothing in the public API
// redirects it. `cognitoUserPoolsTokenProvider.setKeyValueStorage(...)` in
// amplify-auth-bridge.tsx moves only the TOKENS, to per-tab sessionStorage.
//
// That split is the bug. The handshake flag is shared by every tab and survives
// a browser restart; the session it refers to is not. And while
// `inflightOAuth === "true"`, Amplify's TokenOrchestrator deliberately blocks
// getCurrentUser() / fetchAuthSession() on a promise with NO timeout and NO
// rejection path — it resolves only when the flow completes or fails.
//
// So one abandoned trip to the sign-in page (back button, a closed tab, a second
// tab, a browser restart mid-hop) leaves the flag set forever, and every later
// page load hangs inside the bridge's hydrate(). Observed on production
// 2026-09-03: the callback page sat on "Signing you in…" for its full timeout,
// redirected to /login with an error, and the user was then immediately signed
// in — because clearing the stale flag is what finally released the blocked
// hydrate. The error and the success were the same event, in that order.
//
// The rule this module encodes: a page that is NOT completing a redirect has no
// business inheriting a handshake. Only the callback carries `code`+`state`
// (success) or `error` (an explicit provider failure Amplify must still handle)
// back from Cognito; anywhere else those keys are debris and are cleared before
// Amplify.configure runs, so the blocking gate is never armed.
//
// Clearing alone broke the opposite case. The keys were shared, so opening any
// Learn page in a second tab while the first was on QDEV's page wiped the first
// one's handshake, and its sign-in came back "expired". The handshake therefore
// belongs to the tab that started the trip: once Amplify has written it, it moves
// to that tab's sessionStorage (keepHandshakeInTab), and it is put back only when
// that tab returns with an answer (restoreHandshake).
//
// Pure and storage-injected so the whole rule is testable without a browser.

/** The three keys Amplify writes for one redirect handshake. */
export const OAUTH_HANDSHAKE_KEYS = [
  "inflightOAuth",
  "oauthPKCE",
  "oauthState",
] as const;

/** Amplify's key shape: `CognitoIdentityServiceProvider.<clientId>.<name>`. */
export function oauthStorageKey(clientId: string, name: string): string {
  return `CognitoIdentityServiceProvider.${clientId}.${name}`;
}

/**
 * Is this URL Cognito handing a redirect back to us?
 *
 * `code`+`state` is the success shape. `error` is the failure shape, and it must
 * count: Amplify needs the in-flight flag intact to run its own failure path
 * (which is what surfaces a real "access denied" to the user). Anything else —
 * a plain page load, a deep link, a refresh after the flow already finished —
 * is not a redirect and must not keep a handshake alive.
 */
export function isOAuthRedirect(search: string): boolean {
  const p = new URLSearchParams(search);
  return (p.has("code") && p.has("state")) || p.has("error");
}

// Where the visitor was actually headed.
//
// A visitor reaches the sign-in page as `/login?next=<path>`, but the trip to
// QDEV's sign-in page cannot carry that: the redirect URI registered with Cognito
// is a fixed `/auth/callback`, so the query string is gone by the time we return.
// Stash it in sessionStorage — per-tab, which is exactly the scope of one
// redirect round-trip — and read it once on the way back. Without this, every
// sign-in lands on /workspace no matter what the learner clicked, and a buyer
// loses the plan they had picked.
export const OAUTH_NEXT_KEY = "qc:oauth:next";

/**
 * Only same-origin absolute paths; never an open redirect.
 *
 * A leading "//" is a protocol-relative URL, and browsers read "\" as "/"
 * when they parse one, so "/\evil.example" leaves the site just the same.
 * Tabs and newlines are stripped by the URL parser, which lets "/\t/evil"
 * collapse into "//evil". All three are refused before the path is used, and
 * the path is then resolved the way a browser would to confirm it stays here.
 *
 * Resolving also collapses dot segments, so "/.//evil.example" keeps this origin
 * but has the path "//evil.example". The router navigates to that path by itself,
 * where it is a protocol-relative URL again, so the RESOLVED path is checked too.
 */
export function isSafeNext(path: string | null | undefined): path is string {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return false;
  // Backslashes and control characters.
  if (/[\\\u0000-\u001f\u007f]/.test(path)) return false;
  try {
    const url = new URL(path, "https://same.invalid");
    return url.origin === "https://same.invalid" && !url.pathname.startsWith("//");
  } catch {
    return false;
  }
}

/** Minimal storage shape, so tests need no browser and no Amplify. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  removeItem(key: string): void;
}

interface WritableStore extends KeyValueStore {
  setItem(key: string, value: string): void;
}

/** Where a tab keeps the handshake of the trip it started. */
const TAB_HANDSHAKE_KEY = "qc:oauth:handshake";

/**
 * Move the handshake Amplify has just written out of the storage every tab
 * shares. Call it after signInWithRedirect. If the tab's own storage refuses,
 * the keys stay where they are and the trip works as long as no other tab clears
 * them.
 */
export function keepHandshakeInTab(shared: KeyValueStore, tab: WritableStore, clientId: string): void {
  const kept: Record<string, string> = {};
  for (const name of OAUTH_HANDSHAKE_KEYS) {
    const value = shared.getItem(oauthStorageKey(clientId, name));
    if (value !== null) kept[name] = value;
  }
  if (Object.keys(kept).length === 0) return;
  try {
    tab.setItem(TAB_HANDSHAKE_KEY, JSON.stringify(kept));
  } catch {
    return;
  }
  for (const name of OAUTH_HANDSHAKE_KEYS) shared.removeItem(oauthStorageKey(clientId, name));
}

/**
 * Put this tab's handshake back for Amplify to finish, once. Call it before
 * Amplify.configure. Only the answer to this tab's own trip gets it: any other
 * page load, and an older return address opened again, leave it alone.
 */
export function restoreHandshake(
  shared: WritableStore,
  tab: KeyValueStore,
  clientId: string,
  search: string,
): void {
  if (!isOAuthRedirect(search)) return;
  let kept: Record<string, unknown>;
  try {
    kept = JSON.parse(tab.getItem(TAB_HANDSHAKE_KEY) ?? "null") ?? {};
  } catch {
    return;
  }
  const state = new URLSearchParams(search).get("state");
  if (state !== null && state !== kept.oauthState) return;
  tab.removeItem(TAB_HANDSHAKE_KEY);
  for (const name of OAUTH_HANDSHAKE_KEYS) {
    const value = kept[name];
    if (typeof value === "string") shared.setItem(oauthStorageKey(clientId, name), value);
  }
}

/**
 * Drop a handshake this page cannot be part of. Returns the key NAMES cleared
 * (not values — these are CSRF/PKCE secrets) so the caller can log or assert.
 *
 * Safe to call unconditionally on every boot: on a real callback it clears
 * nothing, and when there is no handshake there is nothing to clear.
 */
export function clearStaleOAuthHandshake(
  storage: KeyValueStore,
  clientId: string,
  search: string
): string[] {
  if (isOAuthRedirect(search)) return [];
  const cleared: string[] = [];
  for (const name of OAUTH_HANDSHAKE_KEYS) {
    const key = oauthStorageKey(clientId, name);
    if (storage.getItem(key) === null) continue;
    storage.removeItem(key);
    cleared.push(name);
  }
  return cleared;
}
