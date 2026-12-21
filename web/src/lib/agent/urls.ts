/**
 * Where the agent files live. One module, so the markdown copies, the
 * curriculum data, llms.txt, site.json and the /agents page name the same
 * paths, and build-agent-files.mjs can check every one of them exists.
 */
import type { Locale } from "@/i18n/types";
import { SITE_URL } from "@/lib/site";
import { getRepoUrl, getWheelName, notebookHref } from "@/lib/manifest";

export const abs = (path: string): string => `${SITE_URL}${path}`;
const esPrefix = (locale: Locale) => (locale === "es" ? "/es" : "");

/** The lesson page. Lessons have one URL in both languages (routes.ts). */
export const lessonPath = (slug: string): string => `/learn/${slug}`;
/** The lesson's markdown copy in a language. */
export const lessonMarkdownPath = (slug: string, locale: Locale): string =>
  `${esPrefix(locale)}/learn/${slug}/index.md`;
export const glossaryTermPath = (slug: string, locale: Locale): string => `${esPrefix(locale)}/glossary/${slug}`;
export const glossaryTermMarkdownPath = (slug: string, locale: Locale): string =>
  `${glossaryTermPath(slug, locale)}/index.md`;

export const curriculumPath = (locale: Locale): string => `${esPrefix(locale)}/curriculum.json`;
export const answersPath = (locale: Locale): string => `${esPrefix(locale)}/curriculum-answers.json`;
export const LLMS_TXT_PATH = "/llms.txt";
export const SITE_JSON_PATH = "/site.json";
export const SITEMAP_PATH = "/sitemap.xml";
export const AGENTS_PAGE_PATH = "/agents";
export const SCHEMAS_PATH = "/schemas/";

export const SCHEMA_FILES = {
  curriculum: "curriculum.v1.schema.json",
  answers: "curriculum-answers.v1.schema.json",
  site: "site.v1.schema.json",
  progressBackup: "progress-backup.v1.schema.json",
  playgroundShare: "playground-share.v1.schema.json",
} as const;
export type SchemaName = keyof typeof SCHEMA_FILES;
export const schemaPath = (name: SchemaName): string => `${SCHEMAS_PATH}${SCHEMA_FILES[name]}`;

/** The browser simulator's wheel, as the lab serves it. */
export const wheelPath = (): string => `/lab/files/wheels/${getWheelName()}`;
export const pipInstallLine = (): string => `pip install ${abs(wheelPath())} numpy`;
/**
 * The first lines to run after installing it. `import qcsim` is what
 * registers the braket.* module names; without it a check's own starter
 * (`from braket.circuits import Circuit`) raises ModuleNotFoundError.
 */
export const QCSIM_USAGE = [
  "import qcsim  # registers the braket.* module names",
  "from braket.circuits import Circuit",
  "",
  "circuit = Circuit().h(0).cnot(0, 1)",
  "print(circuit.state_vector())",
].join("\n");

export const repoUrl = (): string => getRepoUrl();
export const qcsimApiUrl = (): string => `${getRepoUrl()}/blob/main/qcsim/API.md`;
export const checkNotebookScriptUrl = (): string => `${getRepoUrl()}/blob/main/scripts/check_notebook.py`;

export const notebookLabPath = (dirName: string, file: string): string => notebookHref(dirName, file);
export const notebookDownloadPath = (dirName: string, file: string): string =>
  `/lab/files/${dirName}/notebooks/${file}`;
export const notebookSourceUrl = (dirName: string, file: string): string =>
  `${getRepoUrl()}/blob/main/${dirName}/notebooks/${file}`;
export const notebookRawUrl = (dirName: string, file: string): string =>
  `${getRepoUrl().replace("https://github.com/", "https://raw.githubusercontent.com/")}/main/${dirName}/notebooks/${file}`;
