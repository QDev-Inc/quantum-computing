/**
 * JSON Schemas (draft 2020-12) for every data file the site publishes or
 * accepts. Generated from the code that writes and reads those files, so an
 * enum here is the code's own list. The committed copies live in
 * web/public/schemas/ and schemas-committed.test.ts fails when one drifts
 * (UPDATE_AGENT_SCHEMAS=1 rewrites them).
 */
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import { BACKUP_BROWSER_KEYS, BACKUP_FORMAT, BACKUP_PROGRESS_KEYS, BACKUP_VERSION } from "@/lib/progress-backup";
import { MAX_SHARE_NAME, MAX_SHARE_SRC, MAX_SHARE_THETA } from "@/lib/circuit-url";
import { SITE_URL } from "@/lib/site";
import { GRADING_METHODS, KIND_NAME } from "./curriculum";
import { SCHEMA_FILES, type SchemaName } from "./urls";

type Schema = Record<string, unknown>;

const DRAFT = "https://json-schema.org/draft/2020-12/schema";
const id = (name: SchemaName) => `${SITE_URL}/schemas/${SCHEMA_FILES[name]}`;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const str = { type: "string" };
const url = { type: "string", format: "uri" };
const strings = { type: "array", items: str };
const lang = { enum: ["en", "es"] };

const CHECK_KINDS = Object.values(KIND_NAME);

const code = {
  type: "object",
  required: ["label", "language", "text"],
  additionalProperties: false,
  properties: { label: str, language: { enum: ["qsim", "python", "json"] }, text: str },
};

const grading = {
  type: "object",
  required: ["method", "params"],
  additionalProperties: false,
  properties: {
    method: { enum: [...GRADING_METHODS] },
    params: {
      type: "object",
      additionalProperties: {
        anyOf: [
          { type: "string" },
          { type: "number" },
          { type: "boolean" },
          strings,
          { type: "array", items: { type: "number" } },
        ],
      },
    },
  },
};

export function curriculumSchema(): Schema {
  return {
    $schema: DRAFT,
    $id: id("curriculum"),
    title: "Quantum Learner curriculum",
    description:
      "Every lesson, chapter, notebook, glossary term and check of the course, as questions only. Reference answers are in a separate file named by `answers`, for after a learner's attempt.",
    type: "object",
    required: ["version", "lang", "site", "simulator", "answers", "teachingOrder", "sections", "glossary"],
    additionalProperties: false,
    properties: {
      version: { const: 1 },
      lang,
      site: {
        type: "object",
        required: ["name", "url", "llmsTxt", "siteJson", "agentsPage", "pageLanguage"],
        additionalProperties: false,
        properties: { name: str, url, llmsTxt: url, siteJson: url, agentsPage: url, pageLanguage: str },
      },
      simulator: {
        type: "object",
        required: ["wheel", "install", "usage", "note", "api"],
        additionalProperties: false,
        properties: { wheel: url, install: str, usage: str, note: str, api: url },
      },
      answers: url,
      teachingOrder: { ...strings, minItems: 1 },
      sections: {
        type: "array",
        items: {
          type: "object",
          required: ["slug", "position", "title", "url", "markdownUrl", "minutes", "chapters", "notebooks", "glossary", "checks"],
          additionalProperties: false,
          properties: {
            slug: str,
            position: { type: "integer", minimum: 1 },
            title: str,
            url,
            markdownUrl: url,
            minutes: { type: "integer", minimum: 0 },
            chapters: {
              type: "array",
              items: {
                type: "object",
                required: ["anchor", "title", "minutes", "interactive", "checks"],
                additionalProperties: false,
                properties: {
                  anchor: str,
                  title: str,
                  minutes: { type: "integer", minimum: 1 },
                  interactive: { type: "integer", minimum: 0 },
                  checks: strings,
                },
              },
            },
            notebooks: {
              type: "array",
              items: {
                type: "object",
                required: ["file", "title", "browserRunnable", "exercises", "minutes", "chapter", "lab", "download", "source", "raw"],
                additionalProperties: false,
                properties: {
                  file: str,
                  title: str,
                  browserRunnable: { type: "boolean" },
                  exercises: { type: "integer", minimum: 0 },
                  minutes: { type: "integer", minimum: 0 },
                  chapter: str,
                  lab: url,
                  download: url,
                  source: url,
                  raw: url,
                },
              },
            },
            glossary: strings,
            checks: {
              type: "array",
              items: {
                type: "object",
                required: ["id", "kind", "anchor", "url", "chapter", "title", "hints", "grading"],
                additionalProperties: false,
                properties: {
                  id: str,
                  kind: { enum: CHECK_KINDS },
                  anchor: str,
                  url,
                  chapter: str,
                  title: str,
                  prompt: str,
                  facts: strings,
                  code: { type: "array", items: code },
                  options: { ...strings, description: "The choices, in the order the page shows them." },
                  fields: {
                    ...strings,
                    description: "The label of each number to give, in order. `grading.params.tolerances` follows the same order.",
                  },
                  review: { ...url, description: "The chapter that teaches a quiz question. It can be in another lesson." },
                  hints: { ...strings, description: "Hints the page offers before an attempt, in order." },
                  hintsAfterMiss: {
                    ...strings,
                    description: "Hints the page shows only after a wrong attempt, in tier order.",
                  },
                  grading,
                },
              },
            },
          },
        },
      },
      glossary: {
        type: "array",
        items: {
          type: "object",
          required: ["slug", "term", "url", "markdownUrl", "section", "definition"],
          additionalProperties: false,
          properties: {
            slug: str,
            term: str,
            url,
            markdownUrl: url,
            section: str,
            definition: {
              type: "object",
              required: ["tex", "text"],
              additionalProperties: false,
              properties: { tex: str, text: str },
            },
          },
        },
      },
    },
  };
}

export function answersSchema(): Schema {
  return {
    $schema: DRAFT,
    $id: id("answers"),
    title: "Quantum Learner reference answers",
    description:
      "One reference answer per check, for tutoring and for verifying a learner's own answer after an attempt. A circuit can be right without matching the reference: grade it with the method in the curriculum file.",
    type: "object",
    required: ["version", "lang", "use", "teachingOrder", "answers"],
    additionalProperties: false,
    properties: {
      version: { const: 1 },
      lang,
      use: { const: "tutoring-and-verification" },
      teachingOrder: { ...strings, minItems: 1 },
      answers: {
        type: "object",
        additionalProperties: {
          type: "object",
          required: ["kind", "reference"],
          additionalProperties: false,
          properties: {
            kind: { enum: CHECK_KINDS },
            reference: {
              anyOf: [str, { type: "object" }],
              description:
                "A challenge or debug reference carries `program` (playground language), `python` (the same circuit for qcsim), `state`, `qubits` and exact `amplitudes` as [re, im] pairs in basis order, qubit 0 the leftmost bit. A quiz question or recall card carries `options` (the text of every right option) or `numbers` (one per field, with its tolerance), and `wrong`: known wrong answers and why each is wrong.",
            },
            example: {
              ...str,
              description:
                "On the last question of an applied task: one full reply to the whole job, in light markdown. It answers the other questions too, so keep it until the learner has answered them all.",
            },
            explanation: { ...str, description: "What the page shows once the learner commits: it explains the answer." },
          },
        },
      },
    },
  };
}

export function siteSchema(): Schema {
  const pair = {
    type: "object",
    required: ["en", "es", "schema"],
    additionalProperties: false,
    properties: { en: url, es: url, schema: url },
  };
  return {
    $schema: DRAFT,
    $id: id("site"),
    title: "Quantum Learner site index",
    description: "Every public page of the site with its markdown, and the data files the site publishes.",
    type: "object",
    required: ["version", "generatedAt", "site", "data", "documents"],
    additionalProperties: false,
    properties: {
      version: { const: 1 },
      generatedAt: { type: "string", format: "date-time" },
      site: {
        type: "object",
        required: ["name", "url", "llmsTxt", "sitemap"],
        additionalProperties: false,
        properties: { name: str, url, llmsTxt: url, sitemap: url },
      },
      data: {
        type: "object",
        required: ["curriculum", "answers", "progressBackup", "playgroundShare"],
        additionalProperties: false,
        properties: {
          curriculum: pair,
          answers: pair,
          progressBackup: { type: "object", required: ["schema"], additionalProperties: false, properties: { schema: url } },
          playgroundShare: { type: "object", required: ["schema"], additionalProperties: false, properties: { schema: url } },
        },
      },
      documents: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "type", "lang", "title", "url", "markdownUrl", "description", "alternates", "text"],
          additionalProperties: false,
          properties: {
            id: str,
            type: { enum: ["page", "lesson", "term", "tool"] },
            lang,
            title: str,
            url,
            markdownUrl: { anyOf: [url, { type: "null" }] },
            description: str,
            alternates: {
              type: "object",
              additionalProperties: false,
              properties: { en: url, es: url },
            },
            text: str,
          },
        },
      },
    },
  };
}

export function progressBackupSchema(): Schema {
  const keyPattern = (keys: { exact: readonly string[]; prefixes: readonly string[] }) =>
    `^(?:${[...keys.exact.map((k) => `${escape(k)}$`), ...keys.prefixes.map((p) => `${escape(p)}.+`)].join("|")})`;
  const summarySection = {
    type: "object",
    required: ["checksTried", "checksTotal", "chaptersRead", "cardsDueToday", "next"],
    additionalProperties: false,
    properties: {
      checksTried: { type: "integer", minimum: 0 },
      checksTotal: { type: "integer", minimum: 0 },
      chaptersRead: { type: "integer", minimum: 0 },
      cardsDueToday: { type: "integer", minimum: 0 },
      next: {
        anyOf: [
          { type: "null" },
          {
            type: "object",
            required: ["checkId", "url"],
            additionalProperties: false,
            properties: { checkId: str, url },
          },
        ],
      },
    },
  };
  return {
    $schema: DRAFT,
    $id: id("progressBackup"),
    title: "Quantum Learner progress backup",
    description:
      "What the Runbook's backup holds: this browser's progress, review schedule and saved circuits. Every value is a string as the browser stores it. `summary` is a read-only digest for a person or an assistant; restoring ignores it.",
    type: "object",
    required: ["format", "version", "exportedAt", "progress", "browser"],
    additionalProperties: false,
    properties: {
      format: { const: BACKUP_FORMAT },
      version: { const: BACKUP_VERSION },
      exportedAt: { type: "string", format: "date-time" },
      progress: {
        type: "object",
        propertyNames: { pattern: keyPattern(BACKUP_PROGRESS_KEYS) },
        additionalProperties: str,
      },
      browser: {
        type: "object",
        propertyNames: { pattern: keyPattern(BACKUP_BROWSER_KEYS) },
        additionalProperties: str,
      },
      summary: { type: "object", additionalProperties: summarySection },
    },
  };
}

export function playgroundShareSchema(): Schema {
  return {
    $schema: DRAFT,
    $id: id("playgroundShare"),
    title: "Quantum Learner playground share link",
    description:
      "The JSON a playground link carries: /playground#c=<base64url of this JSON, unpadded>. `src` is the circuit, one instruction per line; `t` is the theta slider in radians.",
    type: "object",
    required: ["v", "src"],
    additionalProperties: false,
    properties: {
      v: { const: 1 },
      name: { type: "string", minLength: 1, maxLength: MAX_SHARE_NAME },
      src: { type: "string", minLength: 1, maxLength: MAX_SHARE_SRC },
      t: { type: "number", minimum: 0, maximum: MAX_SHARE_THETA },
    },
  };
}

export const SCHEMAS: Record<SchemaName, () => Schema> = {
  curriculum: curriculumSchema,
  answers: answersSchema,
  site: siteSchema,
  progressBackup: progressBackupSchema,
  playgroundShare: playgroundShareSchema,
};

/** The widget kinds the agent layer covers, for the coverage tests. */
export const AGENT_WIDGET_KINDS = [...WIDGET_LANGS];
