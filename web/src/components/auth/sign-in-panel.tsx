"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { LogoMark } from "@/components/logo";
import { useLeaving } from "@/components/pricing/use-leaving";
import { useLocale } from "@/i18n";
import { CREATE_ACCOUNT_LINK_ID, SIGN_IN_BUTTON_ID } from "@/lib/account-ids";
import { isAccountRequired } from "@/lib/auth-config";
import { isSignInError } from "@/lib/login-path";
import { QDEV_SIGN_UP_URL } from "@/lib/qdev-account";

/** Why the last try ended, from ?error=. Its own component because reading the
 *  address needs a Suspense boundary, and the rest of the panel must be in the
 *  exported HTML. */
function LastTry() {
  const { t } = useLocale();
  const error = useSearchParams().get("error");
  if (!isSignInError(error)) return null;
  return (
    <p
      role="alert"
      data-sign-in-error={error}
      className="mt-5 rounded-control border border-dashed border-(--border-strong) px-3 py-2 text-sm text-(--text-primary)"
    >
      {t(`auth.errors.${error}`)}
    </p>
  );
}

/**
 * The one way in: QDEV's own sign-in page. Learn asks for no email address and
 * no password. Where the visitor was headed (?next=) goes with them.
 */
export function SignInPanel() {
  const { t } = useLocale();
  const { signIn } = useAuth();
  const [leaving, setLeaving] = useLeaving();
  const [failed, setFailed] = useState(false);

  const go = async () => {
    // Not `disabled` while busy: that would drop focus to <body> for the trip.
    if (leaving) return;
    setLeaving(true);
    setFailed(false);
    try {
      await signIn(new URLSearchParams(window.location.search).get("next"));
    } catch {
      setFailed(true);
      setLeaving(false);
    }
  };

  return (
    <div className="w-full max-w-[28rem] rounded-card border border-(--bd) bg-(--surface-1) p-6 sm:p-8">
      <LogoMark size={24} />
      <h1 className="mt-5 font-display text-display-md tracking-tight text-(--ink)">
        {t("auth.signInOrCreate")}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-(--text-secondary)">{t("auth.panelBody")}</p>

      <Suspense fallback={null}>
        <LastTry />
      </Suspense>

      <button
        type="button"
        id={SIGN_IN_BUTTON_ID}
        onClick={() => void go()}
        aria-busy={leaving}
        className={`surface-accent interactive focus-ring mt-6 inline-flex w-full items-center justify-center rounded-control px-4 py-2.5 text-sm font-medium ${
          leaving ? "opacity-60" : ""
        }`}
      >
        {t(leaving ? "auth.opening" : "auth.signInWithQdev")}
      </button>
      {failed && (
        <p role="alert" className="mt-3 text-sm text-danger-dark">
          {t("auth.errors.notStarted")}
        </p>
      )}

      <div className="mt-6 border-t border-(--border-hairline) pt-5 text-sm leading-relaxed text-(--text-secondary)">
        <p>
          {t("auth.noAccountYet")}{" "}
          <a
            id={CREATE_ACCOUNT_LINK_ID}
            href={QDEV_SIGN_UP_URL}
            className="focus-ring rounded-xs text-(--text-primary) underline underline-offset-4"
          >
            {t("auth.createAccount")}
          </a>
          . {t("auth.comeBack")}
        </p>
        {!isAccountRequired() && <p className="mt-3">{t("auth.lessonsOpen")}</p>}
      </div>
    </div>
  );
}
