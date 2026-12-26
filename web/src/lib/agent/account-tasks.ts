/**
 * What an assistant can do with an account here, as links and control ids.
 *
 * The other half of availability.ts: a task appears only while the switches it
 * needs are on, so a build without them prints nothing (rule R2 in
 * docs/agent-access.md). llms.txt and the /agents page print this list. A
 * password and a payment stay with the person, and the intro says so.
 */
import type { Locale } from "@/i18n/types";
import { localizePath } from "@/i18n/routes";
import { agentT } from "@/lib/agent/agent-dict";
import {
  ADD_EARLIER_PROGRESS_ID,
  BILLING_SECTION_ID,
  CLOSE_ACCOUNT_LINK_ID,
  CREATE_ACCOUNT_LINK_ID,
  DELETE_DATA_BUTTON_ID,
  DELETE_SIGNED_OUT_BOX_ID,
  REMOVE_EARLIER_PROGRESS_ID,
  SIGN_IN_BUTTON_ID,
  SIGN_OUT_BUTTON_ID,
} from "@/lib/account-ids";
import { isAccountRequired, isAuthConfigured } from "@/lib/auth-config";
import { isBillingConfigured } from "@/lib/billing-client";
import { isSalesOpen, isSyncConfigured } from "@/lib/live-features";
import { loginPath } from "@/lib/login-path";
import { TIER_NAME } from "@/lib/billing-plan";
import { QDEV_CLOSE_ACCOUNT_URL, QDEV_SIGN_UP_URL } from "@/lib/qdev-account";
import { abs } from "./urls";

export interface AccountTask {
  title: string;
  href: string;
  text: string;
}

export function accountTasks(locale: Locale): AccountTask[] {
  if (!isAuthConfigured()) return [];
  const billing = isBillingConfigured();
  const task = (key: string, href: string, values?: Record<string, string>): AccountTask => ({
    title: agentT(locale, `agent.account.${key}Title`, values),
    href,
    text: agentT(locale, `agent.account.${key}`, values),
  });
  const pricing = localizePath("/pricing", locale);
  const billingAt = abs(`/workspace#${BILLING_SECTION_ID}`);
  const manage = agentT(locale, "pricingUi.managePlan");
  const buy = (["plus", "pro"] as const).map((id) =>
    task("buy", abs(`${pricing}?plan=${id}`), {
      plan: TIER_NAME[id],
      button: agentT(locale, "pricingUi.getTier", { name: TIER_NAME[id] }),
      heading: `plan-${id}`,
    }),
  );
  return [
    task("signIn", abs(loginPath("/workspace")), {
      button: agentT(locale, "auth.signInWithQdev"),
      id: SIGN_IN_BUTTON_ID,
    }),
    task("create", QDEV_SIGN_UP_URL, { id: CREATE_ACCOUNT_LINK_ID }),
    task("claim", abs("/workspace"), { add: ADD_EARLIER_PROGRESS_ID, remove: REMOVE_EARLIER_PROGRESS_ID }),
    ...(billing ? [task("plan", billingAt)] : []),
    ...(isSalesOpen() ? [...buy, task("topUp", abs(pricing))] : []),
    ...(billing ? [task("cancel", billingAt, { button: manage })] : []),
    task("signOut", abs("/workspace"), {
      button: agentT(locale, "auth.signOut"),
      id: SIGN_OUT_BUTTON_ID,
    }),
    task("deleteData", abs("/workspace"), {
      id: DELETE_DATA_BUTTON_ID,
      box: DELETE_SIGNED_OUT_BOX_ID,
    }),
    task(billing ? "closeWithPlan" : "close", QDEV_CLOSE_ACCOUNT_URL, { id: CLOSE_ACCOUNT_LINK_ID }),
  ];
}

/** Whether a page can be opened with no account, and where progress is kept, in one sentence. */
export function accountNote(locale: Locale): string {
  if (isAccountRequired()) return agentT(locale, "agent.account.noteRequired");
  const synced = isAuthConfigured() && isSyncConfigured();
  return agentT(locale, synced ? "agent.account.noteSynced" : "agent.account.note");
}

/** What the browser-only tools' descriptions leave out while progress syncs, or null. */
export function syncedToolsNote(locale: Locale): string | null {
  return isAuthConfigured() && isSyncConfigured() ? agentT(locale, "agent.account.toolsSynced") : null;
}
