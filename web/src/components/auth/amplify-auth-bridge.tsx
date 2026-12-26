"use client";

import { useCallback, useEffect, useRef } from "react";
import { Amplify } from "aws-amplify";
import { Hub, sessionStorage as amplifyTokenStorage } from "aws-amplify/utils";
import {
  getCurrentUser,
  fetchAuthSession,
  signInWithRedirect,
  signOut as amplifySignOut,
} from "aws-amplify/auth";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { setCurrentOwner } from "@/lib/progress-owner";
import { amplifyAuthConfig, cognitoConfig, hostedLogoutUrl } from "@/lib/auth-config";
import { leaveSite } from "@/lib/leave-site";
import {
  OAUTH_NEXT_KEY,
  clearStaleOAuthHandshake,
  isSafeNext,
  keepHandshakeInTab,
  oauthStorageKey,
  restoreHandshake,
} from "@/lib/oauth-inflight";
import {
  endSessionEverywhere,
  forgetSessionBegan,
  noteSessionBegan,
  sessionWasEnded,
  watchTabs,
  type SessionTabs,
} from "@/lib/session-tabs";
import { hashEmail } from "@/lib/founding-ten";
import type { AuthBridgeProps } from "./auth-provider";

/** Keep (or forget) where the visitor is headed, for the callback page to read. */
function stashNext(next: string | null): void {
  try {
    if (isSafeNext(next)) window.sessionStorage.setItem(OAUTH_NEXT_KEY, next);
    else window.sessionStorage.removeItem(OAUTH_NEXT_KEY);
  } catch {
    // Blocked storage: the visitor lands on the default destination.
  }
}

/** Storage can be blocked outright, and reading it then throws. The lessons need none of it. */
function quietly(run: () => void): void {
  try {
    run();
  } catch {
    // Amplify falls back to memory by itself.
  }
}

/**
 * Drop this tab's tokens without going anywhere: another tab has signed out, and
 * whatever is open here stays open. Amplify's own signOut always loads QDEV's
 * sign-out address, which the other tab has done already.
 */
function dropTokens(clientId: string): void {
  const prefix = oauthStorageKey(clientId, "");
  for (const key of Object.keys(window.sessionStorage)) {
    if (key.startsWith(prefix)) window.sessionStorage.removeItem(key);
  }
}

/**
 * Owns every aws-amplify v6 import and all the Cognito wiring (configure, token
 * storage, hydrate, Hub events, sign-in, sign-out). It renders nothing and
 * reports state up to AuthProvider via callbacks. AuthProvider loads it through
 * next/dynamic({ ssr: false }), so the ~30 KB-gz Amplify SDK lives in this
 * lazily-fetched client-only chunk instead of every page's initial shared bundle.
 */
export default function AmplifyAuthBridge({
  onStatus,
  onEmailHash,
  onElsewhere,
  registerSignIn,
  registerSignOut,
}: AuthBridgeProps) {
  // Monotonic guard: every hydrate captures a sequence number and only commits its
  // result if it is still the latest. A sign-out / failure event bumps the counter,
  // so a slow in-flight hydrate can never clobber the newer state.
  const seqRef = useRef(0);
  // Signing out loads another page. Until it does, nothing may report
  // "unauthenticated": a page that answers that with a redirect of its own would
  // race the sign-out and could win, leaving the QDEV session open.
  const leavingRef = useRef(false);
  const tabsRef = useRef<SessionTabs | null>(null);

  /** This tab has no session: the anonymous bucket, and a word to the other tabs. */
  const signedOut = useCallback(() => {
    setCurrentOwner(null);
    onEmailHash(null);
    if (leavingRef.current) return;
    onStatus("unauthenticated");
    tabsRef.current?.announce(false);
  }, [onEmailHash, onStatus]);

  /** Somebody signed out in another tab: end this one's session where it stands. */
  const endHere = useCallback(() => {
    seqRef.current++;
    const client = cognitoConfig()?.userPoolClientId;
    if (client) quietly(() => dropTokens(client));
    forgetSessionBegan();
    signedOut();
  }, [signedOut]);

  const hydrate = useCallback(async () => {
    // The sign-out may have come while this tab was asleep or closed.
    if (sessionWasEnded()) return endHere();
    const seq = ++seqRef.current;
    try {
      await getCurrentUser();
      // Identity comes from the ID token's claims, NEVER from fetchUserAttributes:
      // that call is a GetUser request to cognito-idp, which requires the
      // aws.cognito.signin.user.admin scope — a scope tokens from the hosted
      // sign-in page do not carry. Depending on it once meant every such sign-in
      // exchanged tokens successfully and was then reported "unauthenticated".
      const session = await fetchAuthSession();
      const claim = session.tokens?.idToken?.payload?.email;
      const sub = session.tokens?.idToken?.payload?.sub;
      if (seq !== seqRef.current) return; // superseded by a newer hydrate / sign-out
      // Point local progress at THIS account's bucket before anything reads it.
      // Storage is namespaced per owner (progress-owner), so this is what makes
      // one learner's cards, streak and saved circuits invisible to the next
      // account on a shared browser.
      if (typeof sub === "string") setCurrentOwner(sub);
      noteSessionBegan(false);
      onStatus("authenticated");
      tabsRef.current?.announce(true);
      // Hash here, not in the view: this function is already async, so the account
      // surface can stay synchronous. Badge binding uses the EMAIL (see
      // lib/founding-ten) because a sub does not survive account recreation.
      const emailClaim = typeof claim === "string" ? claim : null;
      // Clear any PRIOR account's badge before awaiting the new digest: a re-hydrate
      // that fires signedIn without a preceding signedOut (a callback landing on an
      // already-live session) must not go on showing account A's badge under
      // account B's status for the frame it takes to resolve.
      onEmailHash(null);
      // A cosmetic badge lookup must NEVER be able to speak for auth: a failure
      // here inside hydrate's try would otherwise fall into the catch below and
      // flip a genuinely authenticated session to "unauthenticated" (and, via
      // setCurrentOwner(null), repoint local storage to the anonymous bucket).
      // crypto.subtle can be unavailable (insecure context, embedded webview, a
      // hardened enterprise browser) or the digest can simply reject — either way
      // it must degrade to "no badge", never to "signed out".
      const hash = emailClaim ? await hashEmail(emailClaim).catch(() => null) : null;
      if (seq !== seqRef.current) return;
      onEmailHash(hash);
    } catch {
      if (seq !== seqRef.current) return;
      signedOut();
    }
  }, [endHere, onEmailHash, onStatus, signedOut]);

  useEffect(() => {
    const cfg = amplifyAuthConfig();
    const client = cognitoConfig()?.userPoolClientId;
    tabsRef.current = watchTabs(onElsewhere, endHere);
    if (cfg) {
      // BEFORE configure, and before anything can await a token: drop an OAuth
      // handshake this page is not part of. Amplify keeps those keys in
      // localStorage (shared across tabs, surviving a restart) while the tokens
      // they refer to live in per-tab sessionStorage below, and it BLOCKS
      // getCurrentUser()/fetchAuthSession() on an untimed, unrejectable promise
      // while `inflightOAuth` reads "true". One abandoned sign-in therefore hung
      // hydrate() on every later load until the callback page timed out — sign-in
      // appeared to fail and then instantly succeed, because clearing the flag is
      // what released the blocked call.
      // See lib/oauth-inflight.ts; a real callback (code+state, or error) keeps
      // its handshake, from this tab's own storage, and exchanges normally.
      if (client) {
        quietly(() => {
          clearStaleOAuthHandshake(window.localStorage, client, window.location.search);
          restoreHandshake(window.localStorage, window.sessionStorage, client, window.location.search);
        });
      }
      Amplify.configure(cfg);
      // Scope Cognito tokens to per-tab sessionStorage instead of the v6 default
      // localStorage (shared across same-origin tabs, incl. the Pyodide lab).
      cognitoUserPoolsTokenProvider.setKeyValueStorage(amplifyTokenStorage);
    }
    registerSignIn(async (next) => {
      stashNext(next);
      // Whatever session this tab had is behind it: a sign-out in another tab
      // during the trip must not end the one it is about to get.
      forgetSessionBegan();
      // Pressing Back from QDEV's page can restore this one with the last trip's
      // handshake still set, and Amplify would wait for it for ever.
      if (client) quietly(() => clearStaleOAuthHandshake(window.localStorage, client, ""));
      try {
        // No provider: QDEV's page offers whatever ways in QDEV has.
        await signInWithRedirect();
        // The browser is on its way out, and other tabs clear what they share.
        if (client) quietly(() => keepHandshakeInTab(window.localStorage, window.sessionStorage, client));
      } catch (e) {
        if ((e as Error)?.name !== "UserAlreadyAuthenticatedException") throw e;
        // Signed in already, in a way this page had not noticed. Reading the
        // session again moves the visitor on.
        await hydrate();
      }
    });
    registerSignOut(async () => {
      seqRef.current++; // a pending hydrate must not re-authenticate us mid-sign-out
      leavingRef.current = true;
      onStatus("configuring");
      endSessionEverywhere();
      try {
        await amplifySignOut();
      } catch {
        // Best-effort: a failed (e.g. offline) sign-out must not strand the user.
      }
      // Back to the anonymous bucket. The account's own bucket is NOT deleted —
      // signing back in restores it instantly, even offline — it simply stops
      // being read, so nobody else on this device can see it.
      setCurrentOwner(null);
      onEmailHash(null);
      // Amplify goes to this address itself, but only when its own note that the
      // session came from the hosted page survived. Going there every time means
      // the QDEV session never outlives a sign-out.
      const url = hostedLogoutUrl();
      if (url) leaveSite(url);
    });
    void hydrate();
    // Re-hydrate on sign-in / the callback's token exchange. Clear on sign-out and
    // on any terminal failure so the UI never sits on a stale "authenticated".
    const unsubscribe = Hub.listen("auth", ({ payload }) => {
      switch (payload.event) {
        case "signedIn":
        case "signInWithRedirect":
          noteSessionBegan(true);
          void hydrate();
          break;
        case "signedOut":
        case "tokenRefresh_failure":
        case "signInWithRedirect_failure":
          seqRef.current++;
          signedOut();
          break;
      }
    });
    // Back can restore this page as it was while leaving. Read the session again.
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      leavingRef.current = false;
      if (client) {
        quietly(() => clearStaleOAuthHandshake(window.localStorage, client, window.location.search));
      }
      void hydrate();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      unsubscribe();
      window.removeEventListener("pageshow", onPageShow);
      tabsRef.current?.close();
      tabsRef.current = null;
    };
  }, [endHere, hydrate, registerSignIn, registerSignOut, onElsewhere, onEmailHash, onStatus, signedOut]);

  return null;
}
