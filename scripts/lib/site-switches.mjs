// The switches of web/src/lib/live-features.ts, for the scripts that run after the
// site is built. One setting is never enough to open the store or show the tutor,
// so a script that looked at one alone would describe a site that was not built.
// site-switches.test.mjs compares the names here with the ones the site reads.

/** What accounts need (auth-config.ts). The store and the tutor both need accounts. */
export const SIGN_IN_SETTINGS = [
  "NEXT_PUBLIC_COGNITO_USER_POOL_ID",
  "NEXT_PUBLIC_COGNITO_CLIENT_ID",
  "NEXT_PUBLIC_COGNITO_DOMAIN",
  "NEXT_PUBLIC_AWS_REGION",
];

const isAuthConfigured = (env) => SIGN_IN_SETTINGS.every((name) => Boolean(env[name]));

/** The lesson tutor answers questions, for credits. */
export const isTutorMetered = (env) =>
  Boolean(env.NEXT_PUBLIC_TUTOR_URL) && env.NEXT_PUBLIC_TUTOR_METERED === "1" && isAuthConfigured(env);

/** Plans and top-ups can be bought. */
export const isSalesOpen = (env) =>
  env.NEXT_PUBLIC_SALES_OPEN === "1" && Boolean(env.NEXT_PUBLIC_BILLING_URL) && isAuthConfigured(env);
