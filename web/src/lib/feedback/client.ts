// Sends one module's feedback to lambda/feedback. Signed out or signed in, the
// request is the same: no token, no cookie and nothing else that says who sent
// it. The form is hidden until isFeedbackConfigured() (lib/live-features.ts).
import type { Locale } from "@/i18n/types";

/** The endpoint refuses a longer comment (MAX_COMMENT_CHARS in lambda/feedback/feedback-core.mjs). */
export const MAX_COMMENT_CHARS = 2000;

const TIMEOUT_MS = 15_000;

export interface ModuleFeedback {
  section: string;
  locale: Locale;
  /** Question id to option id. A question left alone is absent. */
  answers: Record<string, string>;
  comment: string;
}

/** Resolves once the feedback is stored; rejects on anything else. */
export async function sendFeedback(feedback: ModuleFeedback): Promise<void> {
  const base = process.env.NEXT_PUBLIC_FEEDBACK_URL;
  if (!base) throw new Error("feedback is not configured");
  const res = await fetch(`${base.replace(/\/+$/, "")}/feedback`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    body: JSON.stringify(feedback),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`feedback failed (${res.status})`);
}
