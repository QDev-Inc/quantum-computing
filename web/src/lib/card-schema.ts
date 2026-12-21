// Parse + validate the JSON inside a ```qcard fenced block: one recall card.
//
//   { "id": "found-superposition-1", "prompt": "...", "answer": "..." }
//
// A plain module so the agent layer (lib/agent/fence-text.ts) can read a card
// without importing the client widget. IMPORTANT: never rename or reuse an
// `id` — it is the localStorage key, so a changed id orphans a learner's card.

export interface CardSpec {
  id: string;
  prompt: string;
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
    return { spec: { id: data.id, prompt: data.prompt, answer: data.answer } };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
