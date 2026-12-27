"use client";

import Link from "next/link";
import { isAccountRequired, isAuthConfigured } from "@/lib/auth-config";
import { isSyncConfigured } from "@/lib/live-features";
import { SITE_NAME } from "@/lib/site";
import { useLocale } from "@/i18n";

// The account card at the foot of a term page. It exists only where an account
// gives a reader something: progress that follows them, or the lessons on a
// build that asks for one. Otherwise there is nothing to offer
// (docs/agent-access.md, R2), and the page's own ways on (term-onward.tsx) are
// what a reader needs.
export function WorkspaceCta() {
  const { t } = useLocale();
  const synced = isAuthConfigured() && isSyncConfigured();
  if (!synced && !isAccountRequired()) return null;
  return (
    <aside className="mt-12 rounded-card border border-(--bd) bg-(--surface-1) p-6">
      <p className="font-display text-display-md tracking-tight text-(--ink)">
        {SITE_NAME}
      </p>
      <p className="mt-1 text-sm text-(--text-secondary)">
        {t(synced ? "home.accountBody" : "home.progressLocal")}
      </p>
      <div className="mt-4">
        <Link
          href="/login"
          className="surface-accent inline-flex items-center rounded-control px-4 py-2 text-sm font-medium"
        >
          {t("auth.signInOrCreate")}
        </Link>
      </div>
    </aside>
  );
}
