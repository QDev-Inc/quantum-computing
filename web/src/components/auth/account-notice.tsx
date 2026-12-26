"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { ClaimAnonProgress } from "@/components/workspace/claim-anon-progress";
import { useLocale } from "@/i18n";
import { useAuth } from "./auth-provider";
import { SignInLink } from "./sign-in-link";

/** The sign-in pages say what matters there themselves. */
const QUIET = new Set(["/login", "/auth/callback"]);

/**
 * Above every page, once sign-in is on: the two moments when what the page shows
 * is not what the person's account holds.
 *
 *   Signed in, with progress in this browser from before. Lessons are open
 *   without an account, so most people have some, and it seems to vanish when
 *   they sign in.
 *
 *   Signed out in this tab, signed in in another. Work done here would quietly
 *   stay out of the account.
 *
 * Without either it renders nothing, and so does a site with no accounts.
 */
export function AccountNotice() {
  const { status, elsewhere } = useAuth();
  const { t } = useLocale();
  const pathname = usePathname() ?? "";
  // Until the next full load. The workspace has the offer in place, and keeps it.
  const [later, setLater] = useState(false);
  if (QUIET.has(pathname)) return null;
  // A lesson's side column is fixed over the left edge from lg up (learn/[section]).
  const beside = pathname.startsWith("/learn/") ? "lg:ml-72" : "";

  if (status === "authenticated") {
    if (later || pathname === "/workspace") return null;
    return (
      <div className={`px-5 md:px-8 ${beside}`}>
        <ClaimAnonProgress onLater={() => setLater(true)} />
      </div>
    );
  }
  if (status !== "unauthenticated" || !elsewhere) return null;
  return (
    <section
      aria-label={t("accountNotice.elsewhereLabel")}
      className={`flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-(--border-hairline) px-5 py-3 text-sm text-(--text-secondary) md:px-8 ${beside}`}
    >
      <p>{t("accountNotice.elsewhere")}</p>
      <SignInLink className="focus-ring rounded-xs text-(--text-primary) underline underline-offset-4">
        {t("accountNotice.elsewhereSignIn")}
      </SignInLink>
    </section>
  );
}
