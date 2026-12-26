/**
 * What this build does not offer, as sentences (rule R2 in docs/agent-access.md).
 *
 * Each line is read from the switch that turns its backend on, so the list
 * shrinks by itself when a backend goes live. What can be done once sign-in
 * and billing are on is written in account-tasks.ts, behind the same switches;
 * for any other backend, describing it to agents is still a deliberate edit.
 * llms.txt and the /agents page print these two lists and nothing else about
 * the backends.
 */
import type { Locale } from "@/i18n/types";
import { agentT } from "@/lib/agent/agent-dict";
import { isAuthConfigured } from "@/lib/auth-config";
import { isSalesOpen, isSyncConfigured, isTutorMetered } from "@/lib/live-features";
import { isQpuConfigured } from "@/lib/qpu-client";
import { isReviewPrefsConfigured } from "@/lib/review-prefs-client";

export const UNAVAILABLE = ["auth", "sync", "tutor", "reviewEmails", "billing", "hardware"] as const;
export type Unavailable = (typeof UNAVAILABLE)[number];

const LIVE: Record<Unavailable, () => boolean> = {
  auth: isAuthConfigured,
  sync: () => isAuthConfigured() && isSyncConfigured(),
  tutor: isTutorMetered,
  reviewEmails: isReviewPrefsConfigured,
  // The line says nothing is for sale, so it follows the store, not the wallet.
  billing: isSalesOpen,
  hardware: isQpuConfigured,
};

/** The backends this build does not have. */
export function unavailable(): Unavailable[] {
  return UNAVAILABLE.filter((k) => !LIVE[k]());
}

/** The same, as sentences in a language. */
export function unavailableLines(locale: Locale): string[] {
  return unavailable().map((k) => {
    // With the tutor on there are credits, so only buying them is unavailable.
    const key = k === "billing" && isTutorMetered() ? "billingTutorMetered" : k;
    return agentT(locale, `agent.unavailable.${key}`);
  });
}
