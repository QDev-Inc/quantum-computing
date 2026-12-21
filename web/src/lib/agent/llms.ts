/**
 * llms.txt (https://llmstxt.org): the one file an assistant reads first.
 *
 * Every URL here comes from urls.ts, and build-agent-files.mjs fails the
 * build when one of them is not in the export (rule R1). The backends that
 * are off appear only under "Not available on this site", built from their
 * switches (rule R2). The file is English; the Spanish copies are linked.
 */
import { translate } from "@/i18n/translate";
import { sectionTitle } from "@/i18n/section-title";
import { getSections } from "@/lib/sections";
import { SITE_NAME } from "@/lib/site";
import { unavailableLines } from "./availability";
import {
  AGENTS_PAGE_PATH,
  SCHEMA_FILES,
  SITE_JSON_PATH,
  SITEMAP_PATH,
  abs,
  answersPath,
  checkNotebookScriptUrl,
  curriculumPath,
  lessonMarkdownPath,
  pipInstallLine,
  qcsimApiUrl,
  repoUrl,
  schemaPath,
  type SchemaName,
} from "./urls";

const SCHEMA_LABEL: Record<SchemaName, string> = {
  curriculum: "curriculum.json",
  answers: "curriculum-answers.json",
  site: "site.json",
  progressBackup: "a Runbook progress backup",
  playgroundShare: "the JSON inside a playground link",
};

export const TOOL_PATHS = ["/playground", "/review", "/runbook", "/workspace", "/credentials"] as const;

export function llmsTxt(): string {
  const t = (key: string) => translate("en", key);
  const lessons = getSections().map((s) => {
    const title = sectionTitle(t, s.slug, s.title);
    return `- [${title}](${abs(lessonMarkdownPath(s.slug, "en"))}): lesson ${s.index + 1} of ${getSections().length}. Spanish: ${abs(lessonMarkdownPath(s.slug, "es"))}`;
  });
  const schemas = (Object.keys(SCHEMA_FILES) as SchemaName[]).map(
    (name) => `- [${SCHEMA_FILES[name]}](${abs(schemaPath(name))}): the JSON Schema of ${SCHEMA_LABEL[name]}`,
  );
  const tools = TOOL_PATHS.map((p) => `- [${p.slice(1)}](${abs(p)}): ${t(`agent.tools.${p.slice(1)}`)}`);
  const unavailable = unavailableLines("en").map((line) => `- ${line}`);
  const parts = [
    `# ${SITE_NAME}`,
    "> Quantum Learner (learn.quantumdev.io) is the Learn product of QDEV: a free course in quantum computing for developers, eight lessons from linear algebra to hybrid quantum-classical jobs, with checks, notebooks that run in the browser and a circuit playground. No account is needed; progress stays in the browser you use.",
    `How to use this course with a learner, and every file listed here, is explained on [For AI agents](${abs(AGENTS_PAGE_PATH)}).`,
    "## Lessons",
    lessons.join("\n"),
    "## Data",
    [
      `- [curriculum.json](${abs(curriculumPath("en"))}): every lesson, chapter, notebook, glossary term and check, as questions with hints and the grading method. Spanish: ${abs(curriculumPath("es"))}`,
      `- [curriculum-answers.json](${abs(answersPath("en"))}): reference answers, for after a learner's attempt. Spanish: ${abs(answersPath("es"))}`,
      `- [site.json](${abs(SITE_JSON_PATH)}): every public page with its full markdown`,
      `- [sitemap.xml](${abs(SITEMAP_PATH)}): the indexed pages`,
      ...schemas,
    ].join("\n"),
    "## Run it yourself",
    [
      `- Install the simulator the browser notebooks use: \`${pipInstallLine()}\`. Its API: ${qcsimApiUrl()}`,
      "- Each notebook in curriculum.json has a `download` URL (the .ipynb file) and a `source` URL on GitHub. No AWS account is needed.",
      `- Check a learner's notebook exercises from a clone of the repo: \`python scripts/check_notebook.py <notebook.ipynb> --json\` (${checkNotebookScriptUrl()}).`,
      `- A playground circuit can be opened from a link: ${abs("/playground")}#c=<base64url of a JSON object>. The format and a worked example are at ${abs(`${AGENTS_PAGE_PATH}#playground`)}.`,
    ].join("\n"),
    "## Teaching with this course",
    [1, 2, 3, 4, 5].map((n) => `${n}. ${t(`agent.teaching.step${n}`)}`).join("\n"),
    "## Browser-only tools",
    tools.join("\n"),
    ...(unavailable.length ? [`## ${t("agent.unavailable.heading")}`, unavailable.join("\n")] : []),
    "## Source",
    `- [${repoUrl().replace("https://github.com/", "")}](${repoUrl()}): the course, the simulator and this site. Its LICENSE file states the terms.`,
  ];
  return `${parts.join("\n\n")}\n`;
}
