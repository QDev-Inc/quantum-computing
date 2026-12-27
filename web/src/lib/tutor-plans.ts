// The tutor models of each plan, as text for the pages that describe the plans.
// The lists are the server's own (lib/tutor.ts), so a card cannot promise a model
// the tutor would refuse.

import { TRIAL_MODEL, TUTOR_MODEL_LABELS, TUTOR_ROSTER } from "@/lib/tutor";

const name = (id: string) => TUTOR_MODEL_LABELS[id] ?? id;

/** "Claude Haiku 4.5 and Claude Sonnet 5", or "" for a plan with no models. */
export function planModels(tier: string, localeTag: string): string {
  return new Intl.ListFormat(localeTag, { type: "conjunction" }).format(
    (TUTOR_ROSTER[tier] ?? []).map(name),
  );
}

/** The one model the free questions use. */
export function trialModel(): string {
  return name(TRIAL_MODEL);
}
