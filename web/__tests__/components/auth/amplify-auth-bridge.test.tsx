/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, act, waitFor } from "@testing-library/react";
import { webcrypto } from "node:crypto";
import { TextEncoder, TextDecoder } from "node:util";

// jsdom does not implement crypto.subtle (or, in this jsdom version, TextEncoder)
// by default; hydrate() now awaits hashEmail (Web Crypto SHA-256 over UTF-8
// bytes), so the real digest needs both. Without this polyfill hashEmail throws
// inside hydrate()'s try block and the whole hydrate reports "unauthenticated" —
// a test-environment artifact, not a real bridge bug (both APIs are universal in
// evergreen browsers on the HTTPS-only origin this ships to).
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
}
if (typeof globalThis.TextEncoder === "undefined") {
  Object.defineProperty(globalThis, "TextEncoder", { value: TextEncoder, configurable: true });
}
if (typeof globalThis.TextDecoder === "undefined") {
  Object.defineProperty(globalThis, "TextDecoder", { value: TextDecoder, configurable: true });
}

const configure = jest.fn();
jest.mock("aws-amplify", () => ({ Amplify: { configure: (...a: unknown[]) => configure(...a) } }));

let hubCb: ((p: { payload: { event: string } }) => void) | null = null;
const hubUnsub = jest.fn();
const tokenStorage = { sentinel: "session-storage" };
jest.mock("aws-amplify/utils", () => ({
  Hub: {
    listen: (_c: string, cb: (p: { payload: { event: string } }) => void) => {
      hubCb = cb;
      return hubUnsub;
    },
  },
  sessionStorage: tokenStorage,
}));

const setKeyValueStorage = jest.fn();
jest.mock("aws-amplify/auth/cognito", () => ({
  cognitoUserPoolsTokenProvider: {
    setKeyValueStorage: (...a: unknown[]) => setKeyValueStorage(...a),
  },
}));

const getCurrentUser = jest.fn();
const fetchAuthSession = jest.fn();
const amplifySignOut = jest.fn();
const signInWithRedirect = jest.fn();
jest.mock("aws-amplify/auth", () => ({
  getCurrentUser: () => getCurrentUser(),
  fetchAuthSession: () => fetchAuthSession(),
  signOut: () => amplifySignOut(),
  signInWithRedirect: (...a: unknown[]) => signInWithRedirect(...a),
}));

const leaveSite = jest.fn();
jest.mock("@/lib/leave-site", () => ({ leaveSite: (...a: unknown[]) => leaveSite(...a) }));

const LOGOUT = "https://auth.example/logout?client_id=testclient&logout_uri=http%3A%2F%2Flocalhost%2F";

/** The ID token QDEV's sign-in gives Learn: who, and no email address. */
const qdevSession = (sub = "u1") => ({ tokens: { idToken: { payload: { sub } } } });

/** A session whose ID token carries an email claim, which only the badge reads. */
const sessionWithEmail = (email: string) => ({
  tokens: { idToken: { payload: { email } } },
});

jest.mock("@/lib/auth-config", () => ({
  amplifyAuthConfig: () => ({ Auth: { Cognito: {} } }),
  cognitoConfig: () => ({ userPoolClientId: "testclient" }),
  hostedLogoutUrl: () => LOGOUT,
}));

// hashEmail stays real by default (the digest is deterministic and near-instant),
// but wrapped in a jest.fn so one test can control exactly when it settles — that
// is the only way to prove the seq-guard around its `await` actually fires.
const actualFoundingTen = jest.requireActual("@/lib/founding-ten") as typeof import("@/lib/founding-ten");
jest.mock("@/lib/founding-ten", () => {
  const actual = jest.requireActual("@/lib/founding-ten");
  return { ...actual, hashEmail: jest.fn(actual.hashEmail) };
});

import AmplifyAuthBridge from "@/components/auth/amplify-auth-bridge";
import { hashEmail } from "@/lib/founding-ten";
import { currentOwner, setCurrentOwner } from "@/lib/progress-owner";

function setup() {
  const onStatus = jest.fn();
  const onEmailHash = jest.fn();
  const onElsewhere = jest.fn();
  let registered: () => Promise<void> = async () => {};
  let signIn: (next: string | null) => Promise<void> = async () => {};
  const registerSignIn = jest.fn((fn: typeof signIn) => {
    signIn = fn;
  });
  const registerSignOut = jest.fn((fn: () => Promise<void>) => {
    registered = fn;
  });
  const view = render(
    <AmplifyAuthBridge
      onStatus={onStatus}
      onEmailHash={onEmailHash}
      onElsewhere={onElsewhere}
      registerSignIn={registerSignIn}
      registerSignOut={registerSignOut}
    />
  );
  return { onStatus, onEmailHash, onElsewhere, getRegistered: () => registered, getSignIn: () => signIn, view };
}

const lastStatus = (m: jest.Mock) => m.mock.calls.at(-1)?.[0];
const lastEmailHash = (m: jest.Mock) => m.mock.calls.at(-1)?.[0];

describe("AmplifyAuthBridge", () => {
  beforeEach(() => {
    hubCb = null;
    localStorage.clear();
    window.history.replaceState({}, "", "/");
    configure.mockReset();
    setKeyValueStorage.mockClear();
    hubUnsub.mockClear();
    getCurrentUser.mockReset();
    fetchAuthSession.mockReset();
    amplifySignOut.mockReset().mockResolvedValue(undefined);
    signInWithRedirect.mockReset().mockResolvedValue(undefined);
    leaveSite.mockReset();
    sessionStorage.clear();
    setCurrentOwner(null);
    (hashEmail as jest.Mock).mockReset().mockImplementation(actualFoundingTen.hashEmail);
  });

  // The abandoned sign-in deadlock. Amplify keeps its OAuth handshake in
  // localStorage while this bridge puts tokens in sessionStorage, and it blocks
  // getCurrentUser() on an untimed, unrejectable promise while `inflightOAuth`
  // reads "true". An abandoned sign-in therefore hung hydrate()
  // on every later page load. The clear must happen BEFORE configure, because
  // configure is what arms that gate.
  it("clears a stale OAuth handshake, before Amplify.configure arms the gate", () => {
    const K = "CognitoIdentityServiceProvider.testclient.";
    localStorage.setItem(K + "inflightOAuth", "true");
    localStorage.setItem(K + "oauthPKCE", "verifier");
    localStorage.setItem(K + "oauthState", "state");
    let flagAtConfigureTime: string | null = "unset";
    configure.mockImplementation(() => {
      flagAtConfigureTime = localStorage.getItem(K + "inflightOAuth");
    });
    getCurrentUser.mockRejectedValue(new Error("no user"));
    setup();
    expect(flagAtConfigureTime).toBeNull();
    expect(localStorage.getItem(K + "oauthPKCE")).toBeNull();
    expect(localStorage.getItem(K + "oauthState")).toBeNull();
  });

  it("keeps the handshake on a real callback, so the token exchange still runs", () => {
    const K = "CognitoIdentityServiceProvider.testclient.";
    localStorage.setItem(K + "inflightOAuth", "true");
    window.history.replaceState({}, "", "/auth/callback?code=abc&state=xyz");
    getCurrentUser.mockRejectedValue(new Error("no user"));
    setup();
    expect(localStorage.getItem(K + "inflightOAuth")).toBe("true");
  });

  it("configures Amplify and scopes Cognito tokens to sessionStorage", async () => {
    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(sessionWithEmail("a@b.com"));
    await act(async () => {
      setup();
    });
    expect(configure).toHaveBeenCalledTimes(1);
    expect(setKeyValueStorage).toHaveBeenCalledWith(tokenStorage);
    // Lock the security-critical order: configure -> scope storage -> first token read,
    // so a future reorder that lets a token op run before sessionStorage is scoped
    // (re-leaking refresh tokens to localStorage) fails CI.
    expect(configure.mock.invocationCallOrder[0]).toBeLessThan(
      setKeyValueStorage.mock.invocationCallOrder[0]
    );
    expect(setKeyValueStorage.mock.invocationCallOrder[0]).toBeLessThan(
      getCurrentUser.mock.invocationCallOrder[0]
    );
  });

  it("hashes the email claim, when a token has one, for the badge lookup", async () => {
    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(sessionWithEmail("a@b.com"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    expect(lastStatus(h.onStatus)).toBe("authenticated");
    // The hash is a THIRD await inside hydrate() (getCurrentUser, fetchAuthSession,
    // then the real Web Crypto digest) — unlike the mocked promises above, a real
    // crypto.subtle.digest can settle a tick later than the one `act()` flush this
    // test already performed, so this one assertion needs to poll rather than
    // assume it landed synchronously with status/email.
    const expectedHash = await hashEmail("a@b.com");
    await waitFor(() => expect(lastEmailHash(h.onEmailHash)).toBe(expectedHash));
  });

  // THE SAME BUG CLASS as the 2026-07-28 outage just below, one call later. There
  // it was fetchUserAttributes throwing inside hydrate's try and getting reported
  // as "unauthenticated" even though the session was genuinely live. hashEmail is
  // the same shape of secondary call — cosmetic, badge-only — and crypto.subtle
  // can genuinely be unavailable (insecure context, embedded webview, a hardened
  // enterprise browser) or the digest can simply reject. A rejection there must
  // degrade to "no badge", never propagate to hydrate's catch and flip a real
  // session (and, via setCurrentOwner(null) in that catch, the local progress
  // bucket) to signed-out.
  it("a REJECTING hashEmail must never speak for auth — status stays authenticated, only the badge disappears", async () => {
    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(sessionWithEmail("a@b.com"));
    (hashEmail as jest.Mock).mockRejectedValueOnce(new Error("crypto.subtle unavailable"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    expect(lastStatus(h.onStatus)).toBe("authenticated");
    await waitFor(() => expect(lastEmailHash(h.onEmailHash)).toBe(null));
    // The rejection must not have been swallowed by hydrate's OUTER catch: if it
    // had, this second, later assertion would see the status flipped back.
    expect(lastStatus(h.onStatus)).toBe("authenticated");
  });

  // QDEV gives no app a member's email address (the owner's decision of
  // 2026-12-21), and tokens from its sign-in page carry no scope to look one up.
  // Hydrate once depended on a call that needs that scope, and reported every such
  // sign-in as signed out. The account's id is all it may need.
  it("a token with the account's id and no email is a full session", async () => {
    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(qdevSession("member-1"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    expect(lastStatus(h.onStatus)).toBe("authenticated");
    expect(currentOwner()).toBe("member-1");
    expect(lastEmailHash(h.onEmailHash)).toBe(null);
    expect(hashEmail).not.toHaveBeenCalled();
  });

  it("resolves unauthenticated when there is no current user", async () => {
    getCurrentUser.mockRejectedValue(new Error("no user"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");
    expect(lastEmailHash(h.onEmailHash)).toBe(null);
  });

  it("re-hydrates on signedIn and clears on signedOut", async () => {
    getCurrentUser.mockRejectedValueOnce(new Error("no user")); // mount: unauthenticated
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");

    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(sessionWithEmail("c@d.com"));
    await act(async () => {
      hubCb!({ payload: { event: "signedIn" } });
    });
    expect(lastStatus(h.onStatus)).toBe("authenticated");
    const expectedHash = await hashEmail("c@d.com");
    await waitFor(() => expect(lastEmailHash(h.onEmailHash)).toBe(expectedHash));

    await act(async () => {
      hubCb!({ payload: { event: "signedOut" } });
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");
    expect(lastEmailHash(h.onEmailHash)).toBe(null);
  });

  it("clears authenticated state on a tokenRefresh_failure event", async () => {
    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(sessionWithEmail("a@b.com"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    expect(lastStatus(h.onStatus)).toBe("authenticated");
    await act(async () => {
      hubCb!({ payload: { event: "tokenRefresh_failure" } });
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");
    expect(lastEmailHash(h.onEmailHash)).toBe(null);
  });

  it("a signedIn hydrate resolving after signedOut does not clobber the signed-out state", async () => {
    getCurrentUser.mockRejectedValueOnce(new Error("no user"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");

    let release: (v: unknown) => void = () => {};
    getCurrentUser.mockReturnValueOnce(
      new Promise((res) => {
        release = res;
      })
    );
    fetchAuthSession.mockResolvedValue(sessionWithEmail("late@x.com"));

    await act(async () => {
      hubCb!({ payload: { event: "signedIn" } });
    });
    await act(async () => {
      hubCb!({ payload: { event: "signedOut" } });
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");

    await act(async () => {
      release({ userId: "u1" });
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");
    expect(lastEmailHash(h.onEmailHash)).toBe(null);
  });

  // The hash adds a SECOND await inside hydrate() (getCurrentUser/fetchAuthSession,
  // then hashEmail), so the seq guard has to hold across it too, independently of
  // the first check. Here hydrate clears the FIRST guard (status/email land as
  // "authenticated"/the real address) and only then gets superseded by a sign-out
  // while hashEmail is still resolving — proving the post-await recheck in
  // amplify-auth-bridge.tsx actually fires, not just the one before it.
  it("a hydrate superseded WHILE ITS HASH IS STILL RESOLVING does not clobber the signed-out emailHash", async () => {
    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(sessionWithEmail("late-hash@x.com"));
    let releaseHash: (v: string) => void = () => {};
    (hashEmail as jest.Mock).mockImplementationOnce(
      () => new Promise<string>((res) => { releaseHash = res; })
    );
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    // Status and email already committed. onEmailHash HAS already fired once —
    // Finding 2's pre-await clear — but only with null, to stop a stale prior
    // badge from showing under this new email while the digest is in flight; the
    // real hash for THIS account has not landed yet.
    expect(lastStatus(h.onStatus)).toBe("authenticated");
    expect(h.onEmailHash).toHaveBeenCalledTimes(1);
    expect(lastEmailHash(h.onEmailHash)).toBe(null);

    await act(async () => {
      hubCb!({ payload: { event: "signedOut" } });
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");
    expect(lastEmailHash(h.onEmailHash)).toBe(null);

    // The stale hash finally resolves — it must be dropped, not clobber the
    // signed-out null with a hash for an account that is no longer current.
    await act(async () => {
      releaseHash(await actualFoundingTen.hashEmail("late-hash@x.com"));
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");
    expect(lastEmailHash(h.onEmailHash)).toBe(null);
  });

  it("signs in through QDEV's page: no provider named, no scope or address of its own", async () => {
    getCurrentUser.mockRejectedValue(new Error("no user"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    await act(async () => {
      await h.getSignIn()("/pricing?plan=plus");
    });
    expect(signInWithRedirect).toHaveBeenCalledTimes(1);
    expect(signInWithRedirect).toHaveBeenCalledWith();
    expect(sessionStorage.getItem("qc:oauth:next")).toBe("/pricing?plan=plus");
  });

  it.each([null, "//evil.example.com/x", "https://evil.example.com"])(
    "keeps no destination for next=%s, and forgets the one before",
    async (next) => {
      sessionStorage.setItem("qc:oauth:next", "/learn/03-algorithms");
      getCurrentUser.mockRejectedValue(new Error("no user"));
      let h!: ReturnType<typeof setup>;
      await act(async () => {
        h = setup();
      });
      await act(async () => {
        await h.getSignIn()(next);
      });
      expect(sessionStorage.getItem("qc:oauth:next")).toBeNull();
    },
  );

  it("drops a handshake left by the last try before starting another", async () => {
    getCurrentUser.mockRejectedValue(new Error("no user"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    const key = "CognitoIdentityServiceProvider.testclient.inflightOAuth";
    localStorage.setItem(key, "true");
    let atRedirect: string | null = "unset";
    signInWithRedirect.mockImplementation(async () => {
      atRedirect = localStorage.getItem(key);
    });
    await act(async () => {
      await h.getSignIn()(null);
    });
    expect(atRedirect).toBeNull();
  });

  it("a trip outlives a Learn page opened in another tab before it is back", async () => {
    const K = "CognitoIdentityServiceProvider.testclient.";
    getCurrentUser.mockRejectedValue(new Error("no user"));
    signInWithRedirect.mockImplementation(async () => {
      localStorage.setItem(K + "inflightOAuth", "true");
      localStorage.setItem(K + "oauthPKCE", "verifier");
      localStorage.setItem(K + "oauthState", "xyz");
    });
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    await act(async () => {
      await h.getSignIn()("/review");
    });
    // Nothing is left where the other tab clears it, or where it would block that tab.
    expect(localStorage.getItem(K + "inflightOAuth")).toBeNull();
    h.view.unmount();

    window.history.replaceState({}, "", "/auth/callback?code=abc&state=xyz");
    const atConfigure: (string | null)[] = [];
    configure.mockImplementation(() => {
      for (const n of ["inflightOAuth", "oauthPKCE", "oauthState"]) atConfigure.push(localStorage.getItem(K + n));
    });
    await act(async () => {
      setup();
    });
    expect(atConfigure).toEqual(["true", "verifier", "xyz"]);
  });

  describe("a sign-out in another tab", () => {
    const K = "CognitoIdentityServiceProvider.testclient.";
    /** What the other tab leaves behind, a moment after this one signed in. */
    const endedElsewhere = () => localStorage.setItem("qc-session:ended", String(Date.now() + 1000));

    async function signedInTab() {
      getCurrentUser.mockResolvedValue({ userId: "u1" });
      fetchAuthSession.mockResolvedValue(qdevSession("member-1"));
      sessionStorage.setItem(K + "u1.refreshToken", "secret");
      sessionStorage.setItem("unrelated", "keep");
      let h!: ReturnType<typeof setup>;
      await act(async () => {
        h = setup();
      });
      expect(lastStatus(h.onStatus)).toBe("authenticated");
      return h;
    }
    const expectEnded = (h: ReturnType<typeof setup>) => {
      expect(lastStatus(h.onStatus)).toBe("unauthenticated");
      expect(currentOwner()).toBe("anon");
      expect(sessionStorage.getItem(K + "u1.refreshToken")).toBeNull();
      expect(sessionStorage.getItem("unrelated")).toBe("keep");
      // This page stays where it is: something may be open in it.
      expect(leaveSite).not.toHaveBeenCalled();
      expect(amplifySignOut).not.toHaveBeenCalled();
    };

    it("ends an open tab's session at once", async () => {
      const h = await signedInTab();
      endedElsewhere();
      await act(async () => {
        window.dispatchEvent(new StorageEvent("storage", { key: "qc-session:ended" }));
      });
      expectEnded(h);
    });

    it("ends it at the next load when the tab was asleep", async () => {
      const first = await signedInTab();
      first.view.unmount();
      endedElsewhere();
      let h!: ReturnType<typeof setup>;
      await act(async () => {
        h = setup();
      });
      expectEnded(h);
    });

    it("does not touch a session that began after it", async () => {
      localStorage.setItem("qc-session:ended", String(Date.now() - 1000));
      const h = await signedInTab();
      await act(async () => {
        window.dispatchEvent(new StorageEvent("storage", { key: "qc-session:ended" }));
      });
      expect(lastStatus(h.onStatus)).toBe("authenticated");
      h.view.unmount();
      await act(async () => {
        h.view = setup().view;
      });
      expect(currentOwner()).toBe("member-1");
    });

    it("signing out here writes it down for the others", async () => {
      const h = await signedInTab();
      await act(async () => {
        await h.getRegistered()();
      });
      expect(Number(localStorage.getItem("qc-session:ended"))).toBeGreaterThan(0);
      expect(sessionStorage.getItem("qc-session:began")).toBeNull();
    });
  });

  it("works with the browser's storage blocked: the page is signed out, not broken", async () => {
    getCurrentUser.mockRejectedValue(new Error("no user"));
    const blocked = () => {
      throw new DOMException("denied", "SecurityError");
    };
    const spies = (["localStorage", "sessionStorage"] as const).map((k) => jest.spyOn(window, k, "get").mockImplementation(blocked));
    let h!: ReturnType<typeof setup>;
    try {
      await act(async () => {
        h = setup();
      });
      expect(lastStatus(h.onStatus)).toBe("unauthenticated");
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });

  it("a trip that cannot start rejects; one that finds a session moves the visitor on", async () => {
    getCurrentUser.mockRejectedValueOnce(new Error("no user"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    signInWithRedirect.mockRejectedValueOnce(new Error("offline"));
    await expect(h.getSignIn()(null)).rejects.toThrow("offline");

    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(qdevSession());
    signInWithRedirect.mockRejectedValueOnce(
      Object.assign(new Error("signed in"), { name: "UserAlreadyAuthenticatedException" }),
    );
    await act(async () => {
      await h.getSignIn()(null);
    });
    expect(lastStatus(h.onStatus)).toBe("authenticated");
  });

  it.each([
    ["Amplify succeeds", () => Promise.resolve()],
    ["Amplify rejects", () => Promise.reject(new Error("network"))],
  ])("signing out ends the QDEV session too when %s, and never reports signed-out while leaving", async (_, impl) => {
    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(qdevSession("member-1"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    amplifySignOut.mockImplementation(() => {
      hubCb!({ payload: { event: "signedOut" } });
      return impl();
    });
    await act(async () => {
      await h.getRegistered()();
    });
    // "unauthenticated" would start a page's own redirect, which could beat this one.
    expect(lastStatus(h.onStatus)).toBe("configuring");
    expect(h.onStatus).not.toHaveBeenCalledWith("unauthenticated");
    expect(currentOwner()).toBe("anon");
    expect(leaveSite).toHaveBeenCalledTimes(1);
    expect(leaveSite).toHaveBeenCalledWith(LOGOUT);
  });

  it("reads the session again when Back restores the page it was leaving", async () => {
    getCurrentUser.mockResolvedValueOnce({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(qdevSession());
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    await act(async () => {
      await h.getRegistered()();
    });
    getCurrentUser.mockRejectedValue(new Error("no user"));
    await act(async () => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    });
    expect(lastStatus(h.onStatus)).toBe("unauthenticated");
  });

  it("unsubscribes the Hub listener on unmount", async () => {
    getCurrentUser.mockResolvedValue({ userId: "u1" });
    fetchAuthSession.mockResolvedValue(sessionWithEmail("a@b.com"));
    let h!: ReturnType<typeof setup>;
    await act(async () => {
      h = setup();
    });
    expect(hubUnsub).not.toHaveBeenCalled();
    h.view.unmount();
    expect(hubUnsub).toHaveBeenCalledTimes(1);
  });
});
