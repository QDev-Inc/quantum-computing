// The marked part of a question: what a right answer is, and how it is judged.
//
// Every ```quiz question and every ```qcard carries one `check`, so the site
// marks the answer and the learner does not. Three forms, and nothing free:
//
//   { "type": "choice", "options": [ {"text": "...", "correct": true},
//                                    {"text": "...", "why": "..."} ] }
//       Exactly one option is correct.
//   { "type": "multi", "options": [ ... ] }
//       "Select every one that is true": at least one correct, at least one not.
//   { "type": "number", "fields": [ {"label": "P(0)", "answer": 0.5,
//                                    "tolerance": 0.005} ],
//     "misses": [ {"values": [1], "why": "..."} ] }
//       One box for each number. `misses` names a wrong answer people really
//       give, and says where it comes from.
//
// Every wrong option carries `why`: what makes it wrong, in one or two
// sentences. It is shown after the answer is committed, never before.
//
// `answer` on the question (or card) is the explanation shown to everyone after
// the commit. Pure functions only: no React, no storage, no clock.

export interface CheckOption {
  text: string;
  correct: boolean;
  /** Why this one is wrong. Always there on a wrong option, never on a right one. */
  why?: string;
}

export interface NumberField {
  /** What the number is: "P(0)", "Shots". Shown beside the box. */
  label: string;
  answer: number;
  /** Largest absolute error still right. 0 for an exact count. */
  tolerance: number;
}

export type AnswerCheck =
  | { type: "choice" | "multi"; options: CheckOption[] }
  | {
      type: "number";
      fields: NumberField[];
      misses: Array<{ values: number[]; why: string }>;
    };

/** What a learner commits: author indexes of the options, or the text of each box. */
export type Attempt = { picks: number[] } | { entries: string[] };

export interface Verdict {
  correct: boolean;
  /** For a number check, which boxes were right, in order. */
  fields?: boolean[];
  /** For each wrong pick, or a known wrong number: why it is wrong. */
  whys: string[];
}

export const MIN_OPTIONS = 3;
export const MAX_OPTIONS = 6;

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

/** Validate a `check`. Throws with a message an author can act on. */
export function parseCheck(data: unknown, where: string): AnswerCheck {
  if (!isObject(data)) throw new Error(`${where} needs a "check": every question is marked`);
  if (data.type === "choice" || data.type === "multi") {
    const raw = data.options;
    if (!Array.isArray(raw) || raw.length < MIN_OPTIONS || raw.length > MAX_OPTIONS) {
      throw new Error(`${where} needs ${MIN_OPTIONS} to ${MAX_OPTIONS} options`);
    }
    const options = raw.map((o: unknown, i): CheckOption => {
      if (!isObject(o) || !isText(o.text)) throw new Error(`${where} option ${i + 1} needs "text"`);
      if (o.correct !== undefined && typeof o.correct !== "boolean") {
        throw new Error(`${where} option ${i + 1} "correct" must be true or false`);
      }
      const correct = o.correct === true;
      if (correct && o.why !== undefined) {
        throw new Error(`${where} option ${i + 1} is correct, so it takes no "why"`);
      }
      if (!correct && !isText(o.why)) {
        throw new Error(`${where} option ${i + 1} is wrong, so it needs "why"`);
      }
      return correct ? { text: o.text, correct } : { text: o.text, correct, why: o.why as string };
    });
    if (new Set(options.map((o) => o.text.trim())).size !== options.length) {
      throw new Error(`${where} has two options with the same text`);
    }
    const right = options.filter((o) => o.correct).length;
    if (data.type === "choice" && right !== 1) {
      throw new Error(`${where} is a "choice", so exactly one option is correct (found ${right})`);
    }
    if (data.type === "multi" && (right === 0 || right === options.length)) {
      throw new Error(`${where} is a "multi", so some options are correct and some are not`);
    }
    return { type: data.type, options };
  }
  if (data.type === "number") {
    if (!Array.isArray(data.fields) || data.fields.length === 0 || data.fields.length > 4) {
      throw new Error(`${where} needs 1 to 4 number fields`);
    }
    const fields = data.fields.map((f: unknown, i): NumberField => {
      if (!isObject(f) || !isText(f.label)) throw new Error(`${where} field ${i + 1} needs a "label"`);
      if (typeof f.answer !== "number" || !Number.isFinite(f.answer)) {
        throw new Error(`${where} field ${i + 1} needs a number "answer"`);
      }
      const tolerance = f.tolerance ?? (Number.isInteger(f.answer) ? 0 : undefined);
      if (typeof tolerance !== "number" || !(tolerance >= 0)) {
        throw new Error(`${where} field ${i + 1} is not a whole number, so it needs a "tolerance"`);
      }
      return { label: f.label, answer: f.answer, tolerance };
    });
    const rawMisses = data.misses ?? [];
    if (!Array.isArray(rawMisses)) throw new Error(`${where} "misses" must be a list`);
    const misses = rawMisses.map((m: unknown, i) => {
      if (
        !isObject(m) ||
        !isText(m.why) ||
        !Array.isArray(m.values) ||
        m.values.length !== fields.length ||
        !m.values.every((v) => typeof v === "number" && Number.isFinite(v))
      ) {
        throw new Error(`${where} miss ${i + 1} needs "why" and one number for each field`);
      }
      const values = m.values as number[];
      if (values.every((v, k) => near(v, fields[k]))) {
        throw new Error(`${where} miss ${i + 1} is a right answer`);
      }
      return { values, why: m.why };
    });
    return { type: "number", fields, misses };
  }
  throw new Error(`${where} "check" type must be "choice", "multi" or "number"`);
}

// A little room for binary floats: 0.1 + 0.2 typed out is still 0.3.
const near = (value: number, field: NumberField): boolean =>
  Math.abs(value - field.answer) <= field.tolerance + 1e-9 * Math.max(1, Math.abs(field.answer));

/**
 * Read a number the way people write one: 0.5, .5, 1/2, 50%, 3e-4, sqrt(2)/2,
 * cos(pi/6)^2. Returns every reading the text allows, because "1,000" is a
 * thousand to one reader and 1.0 to another (0,001 is only ever a decimal);
 * [] when it is not a number.
 * A hand-written parser, never eval.
 */
export function readNumber(text: string): number[] {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/√/g, "sqrt")
    .replace(/\*\*/g, "^")
    .replace(/[\s_]+/g, " ")
    // The unit is on the label; typing it as well is not a mistake.
    .replace(/^(-?) ?\$ ?/, "$1")
    .replace(/ ?[$°]$/, "")
    // 80 000, the way Spanish writes a thousand.
    .replace(/^-?[1-9]\d{0,2}( \d{3})+(?=$|[.,]\d)/, (n) => n.replace(/ /g, ""));
  if (s === "" || s.length > 60) return [];
  const forms = new Set<string>();
  if (s.includes(",")) {
    // As a decimal comma, and as a thousands separator where it can be one.
    if (!/,\d*,/.test(s) && !/\.\d*,/.test(s)) forms.add(s.replace(/(\d),(\d)/g, "$1.$2"));
    if (/^\D*[1-9]\d{0,2}(,\d{3})+(\.\d+)?\D*$/.test(s)) forms.add(s.replace(/,/g, ""));
  } else {
    forms.add(s);
    // 1.000 as a Spanish thousand.
    if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) forms.add(s.replace(/\./g, ""));
  }
  const values = [...forms].map(evaluate).filter((v): v is number => v !== null);
  return [...new Set(values)];
}

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  cos: Math.cos,
  sin: Math.sin,
};

function evaluate(source: string): number | null {
  const tokens = source.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[a-z]+|[-+*/^()%]|\S/g);
  if (!tokens) return null;
  let at = 0;
  const fail = (): never => {
    throw new Error("not a number");
  };
  const sum = (): number => {
    let v = product();
    while (tokens[at] === "+" || tokens[at] === "-") v = tokens[at++] === "+" ? v + product() : v - product();
    return v;
  };
  const product = (): number => {
    let v = signed();
    while (tokens[at] === "*" || tokens[at] === "/") v = tokens[at++] === "*" ? v * signed() : v / signed();
    return v;
  };
  const signed = (): number => {
    if (tokens[at] === "-") return at++, -signed();
    if (tokens[at] === "+") return at++, signed();
    return power();
  };
  const power = (): number => {
    let v = atom();
    if (tokens[at] === "%") {
      at++;
      v /= 100;
    }
    return tokens[at] === "^" ? (at++, v ** signed()) : v;
  };
  const atom = (): number => {
    const token = tokens[at++];
    if (token === undefined) return fail();
    if (/^[\d.]/.test(token)) return Number(token);
    if (token === "pi") return Math.PI;
    if (token === "(") {
      const v = sum();
      return tokens[at++] === ")" ? v : fail();
    }
    // sqrt2 and sqrt(2) both read as the root of two.
    if (Object.hasOwn(FUNCTIONS, token)) return FUNCTIONS[token](atom());
    return fail();
  };
  try {
    const v = sum();
    return at === tokens.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * True when an attempt can be marked: something picked, or a number in every
 * box. An entry that is not a number is refused here, not marked wrong.
 */
export function canMark(check: AnswerCheck, attempt: Attempt): boolean {
  if (check.type === "number") {
    return (
      "entries" in attempt &&
      attempt.entries.length === check.fields.length &&
      attempt.entries.every((e) => readNumber(e).length > 0)
    );
  }
  if (!("picks" in attempt)) return false;
  const valid = attempt.picks.every((i) => Number.isInteger(i) && i >= 0 && i < check.options.length);
  return valid && (check.type === "choice" ? attempt.picks.length === 1 : attempt.picks.length > 0);
}

/** Mark an attempt. Call `canMark` first; one that cannot be marked is wrong here. */
export function mark(check: AnswerCheck, attempt: Attempt): Verdict {
  if (!canMark(check, attempt)) return { correct: false, whys: [] };
  if (check.type === "number") {
    const read = (attempt as { entries: string[] }).entries.map(readNumber);
    const fields = check.fields.map((f, i) => read[i].some((v) => near(v, f)));
    const correct = fields.every(Boolean);
    const miss = correct
      ? undefined
      : check.misses.find((m) =>
          m.values.every((v, i) => read[i].some((r) => near(r, { ...check.fields[i], answer: v }))),
        );
    return { correct, fields, whys: miss ? [miss.why] : [] };
  }
  const picks = new Set((attempt as { picks: number[] }).picks);
  return {
    correct: check.options.every((o, i) => o.correct === picks.has(i)),
    whys: check.options.flatMap((o, i) => (picks.has(i) && o.why ? [o.why] : [])),
  };
}

/**
 * The order the options are shown in: a fixed shuffle of the card's id, so an
 * author can write the right one first and it is not first on the page. The
 * page and the text an AI agent reads use the same order. `turn` moves it on
 * /review, so a card is recalled by its answer and not by its place.
 */
export function optionOrder(cardId: string, count: number, turn = 0): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  let h = 2166136261;
  for (const c of `${cardId}#${turn}`) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  for (let i = count - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    h ^= h >>> 16;
    const j = (h >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
