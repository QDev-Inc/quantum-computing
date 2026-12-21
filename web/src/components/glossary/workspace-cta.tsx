"use client";

import Link from "next/link";
import { isAuthConfigured } from "@/lib/auth-config";
import { isSyncConfigured } from "@/lib/live-features";
import { SITE_NAME } from "@/lib/site";
import { useLocale } from "@/i18n";

// The account note under a glossary page. With accounts and sync on it offers
// sign-up; otherwise it says where progress is kept and offers nothing, since a
// backend that is off is never advertised (docs/agent-access.md, R2).
export function WorkspaceCta() {
  const { t } = useLocale();
  const configured = isAuthConfigured();
  const synced = configured && isSyncConfigured();
  return (
    <aside className="mt-12 rounded-card border border-(--bd) bg-(--surface-1) p-6">
      <p className="font-display text-display-md tracking-tight text-(--ink)">
        {SITE_NAME}
      </p>
      <p className="mt-1 text-sm text-(--text-secondary)">
        {t(synced ? "home.accountBody" : "home.progressLocal")}
      </p>
      {configured && (
        <div className="mt-4">
          <Link
            href="/login?mode=signup"
            className="surface-accent inline-flex items-center rounded-control px-4 py-2 text-sm font-medium"
          >
            {t("home.signUpFree")}
          </Link>
        </div>
      )}
    </aside>
  );
}
