/**
 * The /agents page body (en at /agents, es at /es/agents). A server component:
 * the page is fully rendered into the export, so a fetch agent reads it with
 * no JavaScript, and every value on it comes from the code that publishes it
 * (urls.ts, qsim-dsl.ts, circuit-url.ts, availability.ts), so nothing is
 * retyped. build-agent-files.mjs checks every link here exists in the export.
 */
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/types";
import { agentT } from "@/lib/agent/agent-dict";
import { sectionTitle } from "@/i18n/section-title";
import { getSections } from "@/lib/sections";
import { GATE_NAMES, MAX_QUBITS } from "@/components/quantum/qsim-dsl";
import { MAX_SHARE_NAME, encodeShareHash } from "@/lib/circuit-url";
import { accountTasks, syncedToolsNote } from "@/lib/agent/account-tasks";
import { unavailableLines } from "@/lib/agent/availability";
import { TOOL_PATHS } from "@/lib/agent/llms";
import { tutorApiLines } from "@/lib/agent/tutor-api";
import { PLAYGROUND_TO_QCSIM } from "@/lib/agent/qcsim-python";
import {
  LLMS_TXT_PATH,
  QCSIM_USAGE,
  SCHEMA_FILES,
  SITE_JSON_PATH,
  SITEMAP_PATH,
  abs,
  answersPath,
  checkNotebookScriptUrl,
  curriculumPath,
  lessonMarkdownPath,
  pipInstallLine,
  schemaPath,
  type SchemaName,
} from "@/lib/agent/urls";

/** The worked example on the page: a Bell pair. */
export const PLAYGROUND_EXAMPLE_SRC = "H 0\nCNOT 0 1";
export const playgroundExampleUrl = (): string => abs(`/playground#${encodeShareHash({ src: PLAYGROUND_EXAMPLE_SRC })}`);

export const AGENTS_SECTIONS = ["files", "teaching", "run-locally", "playground", "browser-only", "account", "tutor", "not-available"] as const;
export type AgentsSection = (typeof AGENTS_SECTIONS)[number];

/** The sections this build has: "account" only while someone can sign in, "tutor" only while it answers questions. */
export function agentsSections(): AgentsSection[] {
  const off = new Set<AgentsSection>();
  if (accountTasks("en").length === 0) off.add("account");
  if (tutorApiLines("en").length === 0) off.add("tutor");
  return AGENTS_SECTIONS.filter((id) => !off.has(id));
}

const linkClass = "text-(--text-primary) underline underline-offset-2 focus-ring rounded-xs";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-(--site-nav-h) border-t border-(--border-hairline) pt-10">
      <h2 id={`${id}-heading`} className="font-display text-display-md tracking-tight text-(--ink)">
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-sm leading-relaxed text-(--text-secondary)">{children}</div>
    </section>
  );
}

function FileLink({ href }: { href: string }) {
  return (
    <a href={href} className={`${linkClass} font-mono break-all`}>
      {href.replace(/^https:\/\/learn\.quantumdev\.io/, "")}
    </a>
  );
}

/** Text with `backticked` words set as code, as the teaching steps are written for markdown. */
function withCode(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/).map((part, i) =>
    part.startsWith("`") ? (
      <code key={i} className="font-mono text-[0.95em] text-(--text-primary)">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-sm border border-(--bd) bg-(--surface-1) p-3 font-mono text-[13px] text-(--text-primary)">
      <code>{children}</code>
    </pre>
  );
}

export function AgentsPageContent({ locale }: { locale: Locale }) {
  const t = (key: string, values?: Record<string, string | number>) => agentT(locale, key, values);
  const p = (key: string, values?: Record<string, string | number>) => t(`agentsPage.${key}`, values);
  const unavailable = unavailableLines(locale);
  const [tutorIntro, ...tutor] = tutorApiLines(locale);
  const account = accountTasks(locale);
  const synced = syncedToolsNote(locale);
  const sectionHeading: Record<AgentsSection, string> = {
    files: p("files.heading"),
    teaching: p("teaching.heading"),
    "run-locally": p("run.heading"),
    playground: p("playground.heading"),
    "browser-only": p("browserOnly.heading"),
    account: t("agent.account.heading"),
    tutor: t("agent.tutorApi.heading"),
    "not-available": t("agent.unavailable.heading"),
  };
  const files: Array<[string, string]> = [
    [abs(LLMS_TXT_PATH), p("files.llms")],
    [abs(curriculumPath("en")), p("files.curriculum")],
    [abs(curriculumPath("es")), p("files.curriculumEs")],
    [abs(answersPath("en")), p("files.answers")],
    [abs(answersPath("es")), p("files.answersEs")],
    [abs(SITE_JSON_PATH), p("files.siteJson")],
    [abs(SITEMAP_PATH), p("files.sitemap")],
  ];

  return (
    <div className="max-w-3xl px-5 py-24 md:px-8">
      <header>
        <h1 className="font-display text-display-2xl tracking-tight text-(--ink)">{p("title")}</h1>
        <p className="mt-4 text-lg leading-relaxed text-(--text-secondary)">{p("lede")}</p>
        <nav aria-label={p("onThisPage")} className="mt-8">
          <p className="eyebrow mb-3">{p("onThisPage")}</p>
          <ul className="space-y-1 text-sm">
            {agentsSections().map((id) => (
              <li key={id}>
                <a href={`#${id}`} className={linkClass}>
                  {sectionHeading[id]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <div className="mt-12 space-y-12">
        <Section id="files" title={sectionHeading.files}>
          <ul className="space-y-3">
            {files.map(([href, what]) => (
              <li key={href}>
                <FileLink href={href} />{" "}
                <span className="block">{what}</span>
              </li>
            ))}
          </ul>
          <p>{p("files.lessons")}</p>
          <ul className="list-disc space-y-1 pl-5" aria-label={p("files.lessonsList")}>
            {getSections().map((s) => (
              <li key={s.slug}>
                <a href={abs(lessonMarkdownPath(s.slug, locale))} className={linkClass}>
                  {sectionTitle((k: string) => t(k), s.slug, s.title)}
                </a>
              </li>
            ))}
          </ul>
          <p>{p("files.glossary")}</p>
          <p>{p("files.schemas")}</p>
          <ul className="list-disc space-y-1 pl-5">
            {(Object.keys(SCHEMA_FILES) as SchemaName[]).map((name) => (
              <li key={name}>
                <FileLink href={abs(schemaPath(name))} />
              </li>
            ))}
          </ul>
        </Section>

        <Section id="teaching" title={sectionHeading.teaching}>
          <p>{p("teaching.intro")}</p>
          <ol className="list-decimal space-y-2 pl-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <li key={n}>{withCode(t(`agent.teaching.step${n}`))}</li>
            ))}
          </ol>
          <p>{p("teaching.decision")}</p>
          <p>{t("agent.pageLanguage")}</p>
        </Section>

        <Section id="run-locally" title={sectionHeading["run-locally"]}>
          <p>{p("run.wheel")}</p>
          <Code>{pipInstallLine()}</Code>
          <p>{withCode(p("run.usage"))}</p>
          <Code>{QCSIM_USAGE}</Code>
          <p>{p("run.notebooks")}</p>
          <p>
            {p("run.check")}{" "}
            <a href={checkNotebookScriptUrl()} className={linkClass}>
              scripts/check_notebook.py
            </a>
          </p>
          <Code>{"python scripts/check_notebook.py 01-foundations/notebooks/01-first-circuit.ipynb"}</Code>
          <p>{withCode(p("run.checkJson"))}</p>
          <p>{p("run.noAws")}</p>
        </Section>

        <Section id="playground" title={sectionHeading.playground}>
          <p>{p("playground.lines")}</p>
          <p>{p("playground.gates", { gates: GATE_NAMES.join(", ") })}</p>
          <p>{p("playground.qubits", { n: MAX_QUBITS })}</p>
          <p>{p("playground.share")}</p>
          <Code>{'{"v":1,"name":"…","src":"H 0\\nCNOT 0 1","t":0}'}</Code>
          <p>
            {p("playground.fields", { name: MAX_SHARE_NAME })}{" "}
            <a href={abs(schemaPath("playgroundShare"))} className={linkClass}>
              {SCHEMA_FILES.playgroundShare}
            </a>
          </p>
          <p>{p("playground.example")}</p>
          <p>
            <a href={playgroundExampleUrl()} className={`${linkClass} font-mono break-all`} data-testid="playground-example">
              {playgroundExampleUrl()}
            </a>
          </p>
          <p>{p("playground.qasm")}</p>
          <p>{withCode(p("playground.qcsim"))}</p>
          <table className="w-full border-collapse text-left font-mono text-[13px] text-(--text-primary)">
            <thead>
              <tr className="border-b border-(--bd)">
                <th scope="col" className="py-1.5 pr-4 font-normal text-(--text-secondary)">
                  {p("playground.qcsimInstruction")}
                </th>
                <th scope="col" className="py-1.5 font-normal text-(--text-secondary)">
                  {p("playground.qcsimCall")}
                </th>
              </tr>
            </thead>
            <tbody>
              {PLAYGROUND_TO_QCSIM.map(([instruction, call]) => (
                <tr key={instruction} className="border-b border-(--border-hairline)">
                  <td className="py-1.5 pr-4">{instruction}</td>
                  <td className="py-1.5">{call}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section id="browser-only" title={sectionHeading["browser-only"]}>
          <p>{synced ?? p("browserOnly.intro")}</p>
          <ul className="space-y-3">
            {TOOL_PATHS.map((path) => (
              <li key={path}>
                <a href={path} className={`${linkClass} font-mono`}>
                  {path}
                </a>{" "}
                <span className="block">{t(`agent.tools.${path.slice(1)}`)}</span>
              </li>
            ))}
          </ul>
          <p>
            {p("browserOnly.backup")}{" "}
            <a href={abs(schemaPath("progressBackup"))} className={linkClass}>
              {SCHEMA_FILES.progressBackup}
            </a>
          </p>
        </Section>

        {account.length > 0 && (
          <Section id="account" title={sectionHeading.account}>
            <p>{t("agent.account.intro")}</p>
            <ul className="space-y-3">
              {account.map((a) => (
                <li key={`${a.title} ${a.href}`}>
                  <a href={a.href} className={linkClass}>
                    {a.title}
                  </a>
                  : {withCode(a.text)}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {tutorIntro && (
          <Section id="tutor" title={sectionHeading.tutor}>
            <p>{tutorIntro}</p>
            <ul className="list-disc space-y-2 pl-5 break-words">
              {tutor.map((line) => (
                <li key={line}>{withCode(line)}</li>
              ))}
            </ul>
          </Section>
        )}

        <Section id="not-available" title={sectionHeading["not-available"]}>
          {unavailable.length ? (
            <>
              <p>{p("notAvailable.intro")}</p>
              <ul className="list-disc space-y-1 pl-5">
                {unavailable.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          ) : (
            <p>{p("notAvailable.none")}</p>
          )}
        </Section>
      </div>
    </div>
  );
}
