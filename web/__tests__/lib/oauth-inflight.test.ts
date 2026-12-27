/**
 * The stale-handshake rule that fixes the Google sign-in deadlock.
 *
 * The bug these pin: Amplify keeps `inflightOAuth` in localStorage (shared by
 * every tab, surviving a browser restart) while this app keeps tokens in
 * sessionStorage, and its TokenOrchestrator blocks getCurrentUser() on an
 * unrejectable, untimed promise for as long as that flag reads "true". One
 * abandoned Google click therefore hung every later page load until the
 * callback page's timeout fired. See lib/oauth-inflight.ts.
 */
import {
  isSafeNext,
  OAUTH_HANDSHAKE_KEYS,
  clearStaleOAuthHandshake,
  isOAuthRedirect,
  keepHandshakeInTab,
  restoreHandshake,
  oauthStorageKey,
} from "@/lib/oauth-inflight";

const CLIENT = "3lf3h3q67tgcodeso3rvitfufv";

/** A localStorage stand-in that records what was removed. */
function store(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    keys: () => [...map.keys()],
  };
}

/** A full handshake, exactly as signInWithRedirect writes it. */
function handshake() {
  return {
    [oauthStorageKey(CLIENT, "inflightOAuth")]: "true",
    [oauthStorageKey(CLIENT, "oauthPKCE")]: "verifier-abc",
    [oauthStorageKey(CLIENT, "oauthState")]: "state-xyz",
    // The persistent "this was an OAuth sign-in" marker is NOT handshake state:
    // Amplify reads it at sign-out to decide on the hosted-UI logout hop.
    [oauthStorageKey(CLIENT, "oauthSignIn")]: "true,false",
    "qc-sync:meta": "{}",
  };
}

describe("isOAuthRedirect", () => {
  it("recognizes the success shape (code + state)", () => {
    expect(isOAuthRedirect("?code=abc&state=xyz")).toBe(true);
  });

  it("recognizes the provider-failure shape (error), which Amplify must still handle", () => {
    expect(isOAuthRedirect("?error=access_denied&error_description=nope")).toBe(true);
  });

  it("rejects a half-shape, which cannot complete an exchange", () => {
    expect(isOAuthRedirect("?code=abc")).toBe(false);
    expect(isOAuthRedirect("?state=xyz")).toBe(false);
  });

  it("rejects ordinary page loads", () => {
    expect(isOAuthRedirect("")).toBe(false);
    expect(isOAuthRedirect("?next=%2Freview")).toBe(false);
  });
});

describe("clearStaleOAuthHandshake", () => {
  it("clears a handshake stranded by an abandoned Google click", () => {
    const s = store(handshake());
    expect(clearStaleOAuthHandshake(s, CLIENT, "")).toEqual([...OAUTH_HANDSHAKE_KEYS]);
    for (const name of OAUTH_HANDSHAKE_KEYS) {
      expect(s.getItem(oauthStorageKey(CLIENT, name))).toBeNull();
    }
  });

  it("is what unblocks hydrate: the flag the TokenOrchestrator gates on is gone", () => {
    const s = store(handshake());
    clearStaleOAuthHandshake(s, CLIENT, "");
    expect(s.getItem(oauthStorageKey(CLIENT, "inflightOAuth"))).toBeNull();
  });

  it("leaves a REAL callback untouched, so the token exchange still runs", () => {
    const s = store(handshake());
    expect(clearStaleOAuthHandshake(s, CLIENT, "?code=abc&state=xyz")).toEqual([]);
    expect(s.getItem(oauthStorageKey(CLIENT, "inflightOAuth"))).toBe("true");
    expect(s.getItem(oauthStorageKey(CLIENT, "oauthPKCE"))).toBe("verifier-abc");
    expect(s.getItem(oauthStorageKey(CLIENT, "oauthState"))).toBe("state-xyz");
  });

  it("leaves an explicit provider failure untouched, so Amplify can report it", () => {
    const s = store(handshake());
    expect(clearStaleOAuthHandshake(s, CLIENT, "?error=access_denied")).toEqual([]);
    expect(s.getItem(oauthStorageKey(CLIENT, "inflightOAuth"))).toBe("true");
  });

  it("never touches the sign-out marker or unrelated app keys", () => {
    const s = store(handshake());
    clearStaleOAuthHandshake(s, CLIENT, "");
    expect(s.getItem(oauthStorageKey(CLIENT, "oauthSignIn"))).toBe("true,false");
    expect(s.getItem("qc-sync:meta")).toBe("{}");
  });

  it("is a no-op when there is no handshake, so every boot can call it", () => {
    const s = store({ "qc-sync:meta": "{}" });
    expect(clearStaleOAuthHandshake(s, CLIENT, "")).toEqual([]);
    expect(s.keys()).toEqual(["qc-sync:meta"]);
  });

  it("clears a partial handshake (only the keys actually present)", () => {
    const s = store({ [oauthStorageKey(CLIENT, "inflightOAuth")]: "true" });
    expect(clearStaleOAuthHandshake(s, CLIENT, "")).toEqual(["inflightOAuth"]);
  });

  it("is scoped to one client id, so another pool's keys survive", () => {
    const other = oauthStorageKey("otherclient", "inflightOAuth");
    const s = store({ ...handshake(), [other]: "true" });
    clearStaleOAuthHandshake(s, CLIENT, "");
    expect(s.getItem(other)).toBe("true");
  });

  it("returns only key NAMES, never the PKCE/state secrets", () => {
    const s = store(handshake());
    const cleared = clearStaleOAuthHandshake(s, CLIENT, "");
    expect(cleared.join(" ")).not.toMatch(/verifier-abc|state-xyz/);
  });
});

describe("isSafeNext refuses every way off the site", () => {
  it.each(["/workspace", "/learn/01-foundations#bell", "/glossary/qubit?x=1", "/workspace?next=//a"])("allows %s", (p) => {
    expect(isSafeNext(p)).toBe(true);
  });

  it.each([
    ["protocol-relative", "//evil.example"],
    ["backslash read as a slash", "/\\evil.example"],
    ["backslash later in the path", "/a\\b"],
    ["tab that the URL parser drops", "/\t/evil.example"],
    ["newline that the URL parser drops", "/\n/evil.example"],
    // Dot segments leave the origin alone and collapse the path to "//evil.example",
    // which the router then navigates to as a URL of its own.
    ["single dot segment", "/.//evil.example/x"],
    ["double dot segment", "/pricing/..//evil.example/x"],
    ["encoded single dot segment", "/%2e//evil.example"],
    ["encoded double dot segment", "/a/%2e%2e//evil.example"],
    ["dot segments behind a query", "/.//evil.example?x=1#y"],
    ["absolute URL", "https://evil.example/"],
    ["scheme-only", "javascript:alert(1)"],
    ["relative path", "workspace"],
    ["empty", ""],
  ])("refuses a %s target", (_name, p) => {
    expect(isSafeNext(p)).toBe(false);
  });

  it("refuses null and undefined", () => {
    expect(isSafeNext(null)).toBe(false);
    expect(isSafeNext(undefined)).toBe(false);
  });
});

describe("the handshake belongs to the tab that started the trip", () => {
  const NAMES = OAUTH_HANDSHAKE_KEYS.map((n) => oauthStorageKey(CLIENT, n));
  const held = (s: ReturnType<typeof store>) => NAMES.map((k) => s.getItem(k));
  const ALL = ["true", "verifier-abc", "state-xyz"];
  const ANSWER = "?code=abc&state=state-xyz";

  /** A trip under way: Amplify wrote the keys and the tab took them. */
  function trip() {
    const shared = store(handshake());
    const tab = store();
    keepHandshakeInTab(shared, tab, CLIENT);
    return { shared, tab };
  }

  it("leaves nothing where another tab would clear it, or wait on it", () => {
    const { shared } = trip();
    expect(held(shared)).toEqual([null, null, null]);
    expect(shared.getItem(oauthStorageKey(CLIENT, "oauthSignIn"))).toBe("true,false");
  });

  it("survives a Learn page opened in another tab in the middle of the trip", () => {
    const { shared, tab } = trip();
    clearStaleOAuthHandshake(shared, CLIENT, ""); // what the other tab does as it loads
    restoreHandshake(shared, tab, CLIENT, ANSWER);
    expect(held(shared)).toEqual(ALL);
  });

  it("is given back once, for a refusal as for a code", () => {
    for (const search of [ANSWER, "?error=access_denied&state=state-xyz", "?error=access_denied"]) {
      const { shared, tab } = trip();
      restoreHandshake(shared, tab, CLIENT, search);
      expect(held(shared)).toEqual(ALL);
      expect(tab.keys()).toEqual([]);
    }
  });

  it("waits while this tab looks at another page, or at an older answer", () => {
    const { shared, tab } = trip();
    for (const search of ["", "?next=%2Freview", "?code=old&state=an-older-trip", "?error=x&state=an-older-trip"]) {
      restoreHandshake(shared, tab, CLIENT, search);
      expect(held(shared)).toEqual([null, null, null]);
    }
    restoreHandshake(shared, tab, CLIENT, ANSWER);
    expect(held(shared)).toEqual(ALL);
  });

  it("stays shared when the tab's storage refuses it", () => {
    const shared = store(handshake());
    const full = { ...store(), setItem: () => { throw new Error("quota"); } };
    keepHandshakeInTab(shared, full, CLIENT);
    expect(held(shared)).toEqual(ALL);
  });

  it("ignores a value it did not write", () => {
    const shared = store();
    for (const bad of ["{", "null", "7", '{"inflightOAuth":3}']) {
      restoreHandshake(shared, store({ "qc:oauth:handshake": bad }), CLIENT, "?error=x");
    }
    expect(shared.keys()).toEqual([]);
  });
});
