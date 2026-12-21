/**
 * The agent layer's words, kept out of the client bundle.
 *
 * agent-en/es.ts (widget summaries, fence labels, the teaching order, the
 * markdown labels, tools, what is not available) and agents-page-en/es.ts
 * are read only on the server: by fence-text, the lesson markdown, the
 * curriculum files, llms.txt and the /agents page. They used to be merged
 * into en.ts and es.ts, which put about 8 KB (gzipped) of strings no client
 * component reads into the chunk every page loads. Only the placeholder's
 * own strings (`agent.placeholder.*`) stay in the shipped dictionaries,
 * because widget-fence.tsx renders them in the browser.
 *
 * `agentT` looks a key up here first and falls back to the shipped
 * dictionaries, so one translator serves `agent.widget.qsim.summary` and
 * `widgets.lab.eyebrow` alike. Import it from server code only.
 */
import type { Locale, TranslateValues, TranslationDict } from "@/i18n/types";
import { translate, translateIn } from "@/i18n/translate";
import { agentEn } from "@/i18n/locales/agent-en";
import { agentEs } from "@/i18n/locales/agent-es";
import { agentsPageEn } from "@/i18n/locales/agents-page-en";
import { agentsPageEs } from "@/i18n/locales/agents-page-es";

export const AGENT_DICTS: Record<Locale, TranslationDict> = {
  en: { agent: agentEn, agentsPage: agentsPageEn },
  es: { agent: agentEs, agentsPage: agentsPageEs },
};

/** Translate an agent-layer key (or any shipped key) in a language. */
export function agentT(locale: Locale, key: string, values?: TranslateValues, count?: number): string {
  return translateIn(AGENT_DICTS, locale, key, values, count) ?? translate(locale, key, values, count);
}
