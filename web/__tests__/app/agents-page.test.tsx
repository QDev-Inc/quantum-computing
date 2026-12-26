/**
 * The /agents page, in both languages: what it lists comes from the code that
 * publishes it, every file it links is one the site writes, and it advertises
 * nothing that is off.
 */
import { renderToStaticMarkup } from "react-dom/server";
import AgentsPage, { metadata as metaEn } from "@/app/agents/page";
import AgentsPageEs, { metadata as metaEs } from "@/app/es/agents/page";
import { AGENTS_SECTIONS, PLAYGROUND_EXAMPLE_SRC, playgroundExampleUrl } from "@/components/agents/agents-page-content";
import { GATE_NAMES, MAX_QUBITS } from "@/components/quantum/qsim-dsl";
import { decodeShareHash } from "@/lib/circuit-url";
import { getSections } from "@/lib/sections";
import { SITE_URL } from "@/lib/site";
import { TOOL_PATHS } from "@/lib/agent/llms";
import { ROBOTS_ENTRIES } from "@/lib/agent/robots";
import {
  SCHEMA_FILES,
  SITE_JSON_PATH,
  SITEMAP_PATH,
  answersPath,
  checkNotebookScriptUrl,
  curriculumPath,
  lessonMarkdownPath,
  repoUrl,
  schemaPath,
  type SchemaName,
} from "@/lib/agent/urls";
import { claimHits, r3Hits } from "../_support/agent-copy";

const html = { en: renderToStaticMarkup(<AgentsPage />), es: renderToStaticMarkup(<AgentsPageEs />) };
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const hrefs = (h: string) => [...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));

/** Every file and page the site writes for agents, by path. */
function published(locale: "en" | "es"): Set<string> {
  const s = new Set<string>([SITE_JSON_PATH, SITEMAP_PATH, ...TOOL_PATHS, "/playground"]);
  for (const [url] of ROBOTS_ENTRIES) s.add(url.slice(SITE_URL.length));
  for (const l of ["en", "es"] as const) {
    s.add(curriculumPath(l));
    s.add(answersPath(l));
  }
  for (const sec of getSections()) s.add(lessonMarkdownPath(sec.slug, locale));
  for (const name of Object.keys(SCHEMA_FILES) as SchemaName[]) s.add(schemaPath(name));
  return s;
}

describe.each(["en", "es"] as const)("/agents (%s)", (locale) => {
  const page = html[locale];
  const meta = locale === "en" ? metaEn : metaEs;

  it("has a title, a description and hreflang alternates both ways", () => {
    expect(String(meta.title)).toMatch(locale === "en" ? /^For AI agents/ : /^Para agentes de IA/);
    expect(meta.description).toBeTruthy();
    expect(meta.alternates).toEqual({
      canonical: locale === "en" ? "/agents" : "/es/agents",
      languages: { en: "/agents", es: "/es/agents", "x-default": "/agents" },
    });
  });

  it("has every section, each with an id and a heading, and the tutor's only while it is on", () => {
    const has = (h: string) => AGENTS_SECTIONS.filter((id) => h.includes(`id="${id}"`) && h.includes(`id="${id}-heading"`));
    expect(has(page)).toEqual(AGENTS_SECTIONS.filter((id) => id !== "tutor"));
    expect(page).not.toContain("tutor-heading");

    const on = {
      NEXT_PUBLIC_TUTOR_URL: "https://tutor.example/",
      NEXT_PUBLIC_TUTOR_METERED: "1",
      NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_Pool",
      NEXT_PUBLIC_COGNITO_CLIENT_ID: "client",
      NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
      NEXT_PUBLIC_AWS_REGION: "us-east-2",
    };
    Object.assign(process.env, on);
    try {
      const open = renderToStaticMarkup(locale === "en" ? <AgentsPage /> : <AgentsPageEs />);
      expect(has(open)).toEqual([...AGENTS_SECTIONS]);
      const section = open.slice(open.indexOf('<section id="tutor"'), open.indexOf('<section id="not-available"'));
      expect(section).toContain("https://tutor.example/");
      expect(section).toContain("x-tutor-auth");
      expect(section).not.toContain("{{");
      expect(r3Hits(text(section), `agents-tutor:${locale}`)).toEqual([]);
    } finally {
      for (const k of Object.keys(on)) delete process.env[k];
    }
  });

  it("lists exactly the gates the playground parses, and its qubit cap", () => {
    const t = text(page);
    expect(t).toContain(GATE_NAMES.join(", "));
    expect(t).toContain(String(MAX_QUBITS));
  });

  it("gives a worked share link that decodes to the circuit it names", () => {
    const url = playgroundExampleUrl();
    expect(page).toContain(`href="${url}"`);
    expect(decodeShareHash(url.slice(url.indexOf("#")))?.src).toBe(PLAYGROUND_EXAMPLE_SRC);
  });

  it("links only files and pages the site publishes, or the repository", () => {
    const known = published(locale);
    for (const href of hrefs(page)) {
      if (href.startsWith("#")) continue;
      if (href.startsWith(repoUrl())) {
        expect([href, href === checkNotebookScriptUrl()]).toEqual([href, true]);
        continue;
      }
      const path = (href.startsWith(SITE_URL) ? href.slice(SITE_URL.length) : href).replace(/#.*$/, "");
      expect([href, known.has(path)]).toEqual([href, true]);
    }
  });

  it("advertises nothing that is off outside its list, and carries no R3 breach", () => {
    const t = text(page);
    const cut = page.indexOf('<section id="not-available"');
    expect(cut).toBeGreaterThan(0);
    expect(claimHits(text(page.slice(0, cut)), `agents:${locale}`)).toEqual([]);
    expect(claimHits(`${meta.title} ${meta.description}`, `agents-meta:${locale}`)).toEqual([]);
    expect(r3Hits(t, `agents:${locale}`)).toEqual([]);
  });
});
