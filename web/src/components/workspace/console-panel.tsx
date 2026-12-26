"use client";

import { Panel } from "./panel";
import { BillingRow } from "./billing-row";
import { ReminderPrefs } from "@/components/reminder-prefs";
import { DeleteAccount } from "@/components/auth/delete-account";
import { useLocale } from "@/i18n";

/**
 * Z8 — THE CONSOLE, the CONFIGURE surface (the basement). ONE panel of hairline
 * rows in place of four full-width cards: the review-reminder switch (absent without
 * REVIEW_PREFS_URL — ReminderPrefs self-gates to null), the plan and its billing (absent
 * without BILLING_URL, the same way), the account row with sign-out,
 * and account deletion tucked below its own disclosure so an IRREVERSIBLE action is not
 * peer-weighted with a checkbox (its type-DELETE confirm stays inside).
 */
export function ConsolePanel({
  email,
  onSignOut,
}: {
  email: string | null;
  onSignOut: () => void;
}) {
  const { t } = useLocale();
  const row = "border-t border-(--bd) py-3 first:border-t-0";
  return (
    <Panel title="Console" id="ws-console" as="aside">
      <ReminderPrefs className={row} />

      <BillingRow className={row} />

      <div className={`flex items-center justify-between gap-3 ${row}`}>
        <span className="min-w-0 truncate text-sm text-(--text-body)">
          {email ?? t("common.signedIn")}
        </span>
        <button
          type="button"
          onClick={onSignOut}
          className="shrink-0 rounded-control border border-(--bd) px-3 py-1.5 text-xs font-medium text-(--text-body) interactive focus-ring"
        >
          Sign out
        </button>
      </div>

      <div className={row}>
        <DeleteAccount />
      </div>
    </Panel>
  );
}
