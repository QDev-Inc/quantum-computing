/**
 * How an agent asks the lesson tutor, in the panel or over HTTP. llms.txt and the
 * /agents page print these lines, and only while the tutor answers questions
 * (rule R2 in docs/agent-access.md). The server's side of the same contract is
 * lambda/tutor/tutor-handler.mjs, and the codes and limits here are its own.
 */
import type { Locale } from "@/i18n/types";
import { agentT } from "@/lib/agent/agent-dict";
import { abs } from "@/lib/agent/urls";
import { isTutorMetered } from "@/lib/live-features";
import {
  MAX_QUESTION_CHARS,
  TUTOR_CODES,
  TUTOR_ERROR_SENTINEL,
  TUTOR_META_SENTINEL,
} from "@/lib/tutor";
import { TUTOR_TRIGGER_ID } from "@/lib/layout-regions";

const LINES = ["intro", "panel", "address", "auth", "hash", "request", "status", "stream", "refusal", "codes", "person", "limit"] as const;

/** The contract as sentences, or an empty list while there is no tutor. */
export function tutorApiLines(locale: Locale): string[] {
  if (!isTutorMetered()) return [];
  const values = {
    url: process.env.NEXT_PUBLIC_TUTOR_URL ?? "",
    trigger: `#${TUTOR_TRIGGER_ID}`,
    login: `${abs("/login")}?next=/learn/<slug>`,
    pricing: abs(locale === "es" ? "/es/pricing" : "/pricing"),
    max: MAX_QUESTION_CHARS,
    meta: TUTOR_META_SENTINEL,
    error: TUTOR_ERROR_SENTINEL,
    codes: Object.keys(TUTOR_CODES).map((c) => `\`${c}\``).join(", "),
  };
  return LINES.map((line) => agentT(locale, `agent.tutorApi.${line}`, values));
}
