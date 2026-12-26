import { isSafeNext } from "@/lib/oauth-inflight";

/**
 * Why the last sign-in did not finish. The callback page puts one of these in
 * ?error=, and the sign-in page says it in words.
 *
 *   cancelled   the person said no on QDEV's sign-in page
 *   failed      QDEV sent back any other error
 *   expired     a code came back that could not be used: old, or used before
 *   incomplete  the return address was opened with no code or no state
 *   timeout     nothing came back in time, which is not evidence of a refusal
 */
export const SIGN_IN_ERRORS = ["cancelled", "failed", "expired", "incomplete", "timeout"] as const;
export type SignInError = (typeof SIGN_IN_ERRORS)[number];

export function isSignInError(value: string | null): value is SignInError {
  return SIGN_IN_ERRORS.includes(value as SignInError);
}

/**
 * The sign-in page, keeping where the visitor was headed. An address that would
 * leave this site is dropped here, and the sign-in page checks it again.
 */
export function loginPath(next?: string | null, error?: SignInError): string {
  const query = [
    error ? `error=${error}` : null,
    isSafeNext(next) ? `next=${encodeURIComponent(next)}` : null,
  ].filter(Boolean);
  return query.length ? `/login?${query.join("&")}` : "/login";
}

/** The page the visitor is on, whole: a chosen plan is in the query, a shared circuit in the hash. */
export function currentPath(): string {
  const { pathname, search, hash } = window.location;
  return `${pathname}${search}${hash}`;
}

/**
 * What the return address says about a sign-in that did not finish. QDEV's page
 * comes back with ?error= when it was refused, and with a code and a state when
 * it was not, so a code and a state with no session means the code could not be
 * used: it is old, was used before, or belongs to a trip this browser did not
 * start.
 */
export function failureReason(search: string): SignInError {
  const p = new URLSearchParams(search);
  const error = p.get("error");
  if (error === "access_denied") return "cancelled";
  if (error) return "failed";
  return p.has("code") && p.has("state") ? "expired" : "incomplete";
}
