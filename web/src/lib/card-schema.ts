// Parse + validate the JSON inside a ```qcard fenced block: one marked question.
//
//   { "id": "found-superposition-1", "prompt": "...", "hint"?: "...",
//     "check": {...}, "answer": "..." }
//
// `check` is what the site marks (see answer-check.ts). `answer` is the
// explanation shown after the commit, right or wrong.
//
// A plain module so the agent layer (lib/agent/fence-text.ts) can read a card
// without importing the client widget. IMPORTANT: never rename or reuse an
// `id` — it is the localStorage key, so a changed id orphans a learner's card.

import { parseCheck, type AnswerCheck } from "./answer-check";

export interface CardSpec {
  id: string;
  prompt: string;
  hint?: string;
  check: AnswerCheck;
  answer: string;
}

export interface ParsedCard {
  spec?: CardSpec;
  error?: string;
}

export function parseCard(source: string): ParsedCard {
  try {
    const data = JSON.parse(source) as Partial<CardSpec>;
    if (typeof data.id !== "string" || !data.id.trim()) {
      throw new Error('card needs a non-empty string "id"');
    }
    if (typeof data.prompt !== "string" || typeof data.answer !== "string") {
      throw new Error('card needs string "prompt" and "answer" fields');
    }
    if (data.hint != null && typeof data.hint !== "string") {
      throw new Error('card "hint" must be a string');
    }
    return {
      spec: {
        id: data.id,
        prompt: data.prompt,
        ...(data.hint ? { hint: data.hint } : {}),
        check: parseCheck(data.check, "card"),
        answer: data.answer,
      },
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
