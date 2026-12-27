"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { useLocale } from "@/i18n";
import { OAUTH_NEXT_KEY, isSafeNext } from "@/lib/oauth-inflight";
import { replacePage } from "@/lib/leave-site";
import { failureReason, loginPath } from "@/lib/login-path";

// A backstop, not a verdict. Nothing here can observe the token exchange, so a
// timeout means "this did not resolve in time" and NEVER "you were refused" —
// the two get different messages for that reason.
const CALLBACK_TIMEOUT_MS = 15000;

/** Where the visitor was headed before the trip, if anywhere safe. */
function stashedNext(): string | null {
  try {
    const next = window.sessionStorage.getItem(OAUTH_NEXT_KEY);
    return isSafeNext(next) ? next : null;
  } catch {
    // Private mode / blocked storage: fall back to the default destination.
    return null;
  }
}

/** The same, read once: a later sign-in must not inherit it. */
function consumeNext(): string {
  const next = stashedNext();
  try {
    window.sessionStorage.removeItem(OAUTH_NEXT_KEY);
  } catch {
    /* blocked storage kept nothing */
  }
  return next ?? "/workspace";
}

const never = () => () => {};

export default function CallbackPage() {
  const router = useRouter();
  const { t } = useLocale();
  const { status } = useAuth();
  // Read before the sign-in code loads: it takes the parameters out of the
  // address once it is done with them.
  const [search] = useState(() =>
    typeof window === "undefined" ? "" : window.location.search,
  );
  const next = useSyncExternalStore(never, stashedNext, () => null);

  useEffect(() => {
    if (status === "unconfigured") {
      router.replace("/");
      return;
    }
    if (status === "authenticated") {
      router.replace(consumeNext());
      return;
    }
    // The stash stays in place on both ways out below, so a second try still
    // ends up where the visitor was headed.
    if (status === "unauthenticated") {
      router.replace(loginPath(stashedNext(), failureReason(search)));
      return;
    }
    // Still exchanging the code. The page must never hang, so it stops waiting,
    // with a full load: the exchange has to be over before another trip starts,
    // or its late failure is taken for the new trip's.
    const timer = setTimeout(
      () => replacePage(loginPath(stashedNext(), "timeout")),
      CALLBACK_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [status, router, search]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <p role="status" className="text-sm text-(--text-secondary)">
        {t("auth.signingIn")}
      </p>
      {/* A plain link, for the same reason as the timeout above. */}
      <a
        href={loginPath(next)}
        className="focus-ring rounded-xs text-sm text-(--text-primary) underline underline-offset-4"
      >
        {t("auth.startAgain")}
      </a>
    </div>
  );
}
