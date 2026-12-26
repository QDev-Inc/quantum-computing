// Single source of the Cognito env gate. Reads process.env at CALL TIME (not at
// import time) so tests can set/clear vars per-case, exactly like ask-tutor.tsx.
// All four values are PUBLIC client identifiers — safe to inline as NEXT_PUBLIC_*.
// The feature stays fully inert until all four are present (mirrors the tutor's
// NEXT_PUBLIC_TUTOR_URL gate).

export interface CognitoConfig {
  userPoolId: string;
  userPoolClientId: string;
  /** Host (no scheme) of QDEV's sign-in pages: sign-in, tokens and sign-out. */
  domain: string;
  /** Part of the gate only: the user pool id already names the region. */
  region: string;
}

export function cognitoConfig(): CognitoConfig | null {
  const userPoolId = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID;
  const userPoolClientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID;
  // QDEV's stack prints this as an address, and everything here wants the host.
  const domain = process.env.NEXT_PUBLIC_COGNITO_DOMAIN?.replace(/^https:\/\//, "").replace(/\/+$/, "");
  const region = process.env.NEXT_PUBLIC_AWS_REGION;
  if (!userPoolId || !userPoolClientId || !domain || !region) return null;
  return { userPoolId, userPoolClientId, domain, region };
}

export function isAuthConfigured(): boolean {
  return cognitoConfig() !== null;
}

/**
 * Lessons and tools ask for an account. Off unless the value is exactly "1", and
 * separate from isAuthConfigured() on purpose: turning sign-in on must never
 * close a page that was open. With this off, only what belongs to an account
 * (buying, the wallet, sync) asks for one.
 */
export function isAccountRequired(): boolean {
  return process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT === "1" && isAuthConfigured();
}

/** The site's own address, as the QDEV app client lists it for this site. */
function siteOrigin(): string {
  return typeof window !== "undefined" ? window.location.origin : "https://learn.quantumdev.io";
}

/**
 * Where a sign-out ends: QDEV's sign-in session is closed too, and it returns
 * the visitor to the home page. Without this step the next person on the same
 * computer would be signed straight back in as the last one.
 */
export function hostedLogoutUrl(): string | null {
  const c = cognitoConfig();
  if (!c) return null;
  const query = new URLSearchParams({
    client_id: c.userPoolClientId,
    logout_uri: `${siteOrigin()}/`,
  });
  return `https://${c.domain}/logout?${query}`;
}

export function amplifyAuthConfig(): Record<string, unknown> | null {
  const c = cognitoConfig();
  if (!c) return null;
  // Both addresses must be listed, character for character, on the QDEV app
  // client: <origin>/auth/callback to return to and <origin>/ after sign-out.
  const origin = siteOrigin();
  return {
    Auth: {
      Cognito: {
        userPoolId: c.userPoolId,
        userPoolClientId: c.userPoolClientId,
        loginWith: {
          oauth: {
            domain: c.domain,
            // Exactly these two. QDEV gives no app a member's email address, so
            // asking for "email" would only be refused.
            scopes: ["openid", "profile"],
            redirectSignIn: [`${origin}/auth/callback`],
            redirectSignOut: [`${origin}/`],
            responseType: "code",
          },
        },
      },
    },
  };
}
