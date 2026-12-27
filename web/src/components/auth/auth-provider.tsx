"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { isAuthConfigured } from "@/lib/auth-config";

export type AuthStatus =
  | "unconfigured"
  | "configuring"
  | "authenticated"
  | "unauthenticated";

type SignIn = (next: string | null) => Promise<void>;
type SignOut = () => Promise<void>;

export interface AuthContextValue {
  status: AuthStatus;
  /** SHA-256 of the email in the ID token, for a Founding Ten badge. QDEV gives
   *  no app that claim, so it is null for everyone; see lib/founding-ten. */
  emailHash: string | null;
  /** Signed out here while another Learn tab of this browser is signed in: each tab signs in by itself. */
  elsewhere: boolean;
  /**
   * Sends the browser to QDEV's sign-in page, to come back to `next` if that is
   * a path on this site. Rejects if the trip could not start.
   */
  signIn: SignIn;
  /**
   * Ends the session here and on QDEV's sign-in page, then loads the home page.
   * The browser leaves, so a caller has nothing to do afterwards.
   */
  signOut: SignOut;
}

const AuthContext = createContext<AuthContextValue>({
  status: "unconfigured",
  emailHash: null,
  elsewhere: false,
  signIn: async () => {},
  signOut: async () => {},
});

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

export interface AuthBridgeProps {
  onStatus: (s: AuthStatus) => void;
  onEmailHash: (h: string | null) => void;
  onElsewhere: (elsewhere: boolean) => void;
  registerSignIn: (fn: SignIn) => void;
  registerSignOut: (fn: SignOut) => void;
}

/**
 * Stands in when the sign-in code does not download. The lessons need no
 * account, so a failed download must leave the page as a signed-out visitor
 * sees it, not take it down.
 */
export function SignInUnavailable({ onStatus, registerSignIn }: AuthBridgeProps) {
  useEffect(() => {
    registerSignIn(async () => {
      throw new Error("sign-in did not load");
    });
    onStatus("unauthenticated");
  }, [onStatus, registerSignIn]);
  return null;
}

// The aws-amplify SDK (~30 KB gz) lives entirely inside this lazily-loaded,
// client-only chunk so it stays out of every page's initial shared bundle — the
// provider itself imports no Amplify code. The bridge does the Cognito work and
// reports state back through the callbacks below.
const AmplifyAuthBridge = dynamic<AuthBridgeProps>(
  () => import("./amplify-auth-bridge").catch(() => ({ default: SignInUnavailable })),
  { ssr: false },
);

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isAuthConfigured();
  const [status, setStatus] = useState<AuthStatus>(
    configured ? "configuring" : "unconfigured"
  );
  const [emailHash, setEmailHash] = useState<string | null>(null);
  const [elsewhere, setElsewhere] = useState(false);

  // The bridge registers the real (Amplify) functions; the context exposes stable
  // indirections so consumers don't depend on the lazily-loaded module.
  const signOutRef = useRef<SignOut>(async () => {});
  const signOut = useCallback(() => signOutRef.current(), []);
  const registerSignOut = useCallback((fn: SignOut) => {
    signOutRef.current = fn;
  }, []);

  // A press on "Sign in" can come before the bridge has loaded. It waits here,
  // so the first press always counts.
  const signInRef = useRef<SignIn | null>(null);
  const waitingRef = useRef<((fn: SignIn) => void)[]>([]);
  const signIn = useCallback<SignIn>(async (next) => {
    const fn =
      signInRef.current ??
      (await new Promise<SignIn>((resolve) => waitingRef.current.push(resolve)));
    await fn(next);
  }, []);
  const registerSignIn = useCallback((fn: SignIn) => {
    signInRef.current = fn;
    for (const resolve of waitingRef.current.splice(0)) resolve(fn);
  }, []);

  return (
    <AuthContext.Provider value={{ status, emailHash, elsewhere, signIn, signOut }}>
      {configured && (
        <AmplifyAuthBridge
          onStatus={setStatus}
          onEmailHash={setEmailHash}
          onElsewhere={setElsewhere}
          registerSignIn={registerSignIn}
          registerSignOut={registerSignOut}
        />
      )}
      {children}
    </AuthContext.Provider>
  );
}
