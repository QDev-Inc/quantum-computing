/**
 * robots.txt, written as text so it can carry the comment block that names
 * the agent files (qdev-home's robots.txt is the model). No Content-Signal
 * and no License line: the licensing decision is the founder's and is open
 * (docs/agent-access.md).
 *
 * Deliberately NO Disallow for /e2e-fixtures/ or /lab/: those pages carry a
 * noindex (a rendered meta, or the X-Robots-Tag header in customHttp.yml),
 * which crawlers only honour if the URL stays crawlable. A robots.txt
 * Disallow would hide the noindex and permit reference-only ("indexed,
 * though blocked") listings. Noindex plus absence from the sitemap is the
 * correct exclusion; a Disallow would cancel it.
 */
import { SITE_URL } from "@/lib/site";
import {
  LLMS_TXT_PATH,
  SCHEMA_FILES,
  SITE_JSON_PATH,
  SITEMAP_PATH,
  abs,
  answersPath,
  curriculumPath,
  schemaPath,
  type SchemaName,
} from "./urls";

/**
 * The files the comment block names, with one line each, in order. Each
 * schema is named by its own URL: /schemas/ is a folder with no index page,
 * and a static host answers 404 for it.
 */
export const ROBOTS_ENTRIES: ReadonlyArray<readonly [string, string]> = [
  [abs(LLMS_TXT_PATH), "what is on the site, in plain text"],
  [abs(SITE_JSON_PATH), "every public page, as markdown"],
  [abs(curriculumPath("en")), "every lesson, chapter and check, as data"],
  [abs(curriculumPath("es")), "the same, in Spanish"],
  [abs(answersPath("en")), "reference answers, for after a learner's attempt"],
  ...(Object.keys(SCHEMA_FILES) as SchemaName[]).map(
    (name) => [abs(schemaPath(name)), `the JSON Schema of ${SCHEMA_FILES[name].replace(".v1.schema.json", "")} data`] as const,
  ),
];

export function robotsTxt(): string {
  const width = Math.max(...ROBOTS_ENTRIES.map(([url]) => url.length)) + 3;
  return [
    `# ${SITE_URL.replace("https://", "")} is open to people, search engines and AI agents.`,
    "#",
    "# Machine-readable entry points:",
    ...ROBOTS_ENTRIES.map(([url, what]) => `#   ${url.padEnd(width)}${what}`),
    "",
    "User-Agent: *",
    "Allow: /",
    "",
    `Sitemap: ${abs(SITEMAP_PATH)}`,
    "",
  ].join("\n");
}
