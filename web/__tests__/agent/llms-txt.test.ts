import { llmsTxt, TOOL_PATHS } from "@/lib/agent/llms";
import { GET } from "@/app/llms.txt/route";
import pages from "@/lib/agent/pages.json";
import { getSections } from "@/lib/sections";
import { SITE_URL } from "@/lib/site";
import {
  AGENTS_PAGE_PATH,
  LLMS_TXT_PATH,
  SCHEMA_FILES,
  SITE_JSON_PATH,
  SITEMAP_PATH,
  answersPath,
  curriculumPath,
  lessonMarkdownPath,
  repoUrl,
  schemaPath,
  wheelPath,
  type SchemaName,
} from "@/lib/agent/urls";
import { readFileSync } from "fs";
import { join } from "path";
import { agentT } from "@/lib/agent/agent-dict";
import { unavailableLines } from "@/lib/agent/availability";
import { TUTOR_TRIGGER_ID } from "@/lib/layout-regions";
import { MAX_QUESTION_CHARS, TUTOR_CODES, TUTOR_ERROR_SENTINEL, TUTOR_META_SENTINEL } from "@/lib/tutor";
import { claimHits, r3Hits } from "../_support/agent-copy";

const ACCOUNTS = {
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_Pool",
  NEXT_PUBLIC_COGNITO_CLIENT_ID: "client",
  NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
  NEXT_PUBLIC_AWS_REGION: "us-east-2",
};
const BILLING = { ...ACCOUNTS, NEXT_PUBLIC_BILLING_URL: "https://billing.example.com" };
const STORE = { ...BILLING, NEXT_PUBLIC_SALES_OPEN: "1" };

const SWITCHES = [
  "NEXT_PUBLIC_TUTOR_URL",
  "NEXT_PUBLIC_TUTOR_METERED",
  "NEXT_PUBLIC_SYNC_URL",
  "NEXT_PUBLIC_BILLING_URL",
  "NEXT_PUBLIC_SALES_OPEN",
  "NEXT_PUBLIC_QPU_URL",
  "NEXT_PUBLIC_REVIEW_PREFS_URL",
  "NEXT_PUBLIC_COGNITO_USER_POOL_ID",
  "NEXT_PUBLIC_COGNITO_CLIENT_ID",
  "NEXT_PUBLIC_COGNITO_DOMAIN",
  "NEXT_PUBLIC_AWS_REGION",
  "NEXT_PUBLIC_REQUIRE_ACCOUNT",
];
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of SWITCHES) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of SWITCHES) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

/** Every path the site publishes for agents, from the code that writes them. */
function knownPaths(): Set<string> {
  const paths = new Set<string>([LLMS_TXT_PATH, SITE_JSON_PATH, SITEMAP_PATH, AGENTS_PAGE_PATH, wheelPath(), ...TOOL_PATHS]);
  for (const l of ["en", "es"] as const) {
    paths.add(curriculumPath(l));
    paths.add(answersPath(l));
    for (const s of getSections()) paths.add(lessonMarkdownPath(s.slug, l));
  }
  for (const name of Object.keys(SCHEMA_FILES) as SchemaName[]) paths.add(schemaPath(name));
  for (const p of pages.pages) if (!p.path.includes("*")) paths.add(p.path);
  return paths;
}

const urls = (text: string) => [...text.matchAll(/https?:\/\/[^\s)`>]+/g)].map((m) => m[0].replace(/[.,]$/, ""));

describe("llms.txt", () => {
  it("follows the llmstxt shape: a title, a quote, then sections", () => {
    const lines = llmsTxt().split("\n");
    expect(lines[0]).toBe("# Quantum Learner");
    expect(lines[2].startsWith("> ")).toBe(true);
    const headings = lines.filter((l) => l.startsWith("## "));
    expect(headings).toEqual([
      "## Lessons",
      "## Data",
      "## Run it yourself",
      "## Teaching with this course",
      "## Browser-only tools",
      "## Not available on this site",
      "## Source",
    ]);
  });

  it("lists every lesson in both languages", () => {
    const text = llmsTxt();
    for (const s of getSections()) {
      expect(text).toContain(`${SITE_URL}${lessonMarkdownPath(s.slug, "en")}`);
      expect(text).toContain(`${SITE_URL}${lessonMarkdownPath(s.slug, "es")}`);
    }
  });

  it("names only files the site publishes, or the repository", () => {
    const known = knownPaths();
    for (const url of urls(llmsTxt())) {
      if (url.startsWith(repoUrl())) continue;
      expect(url.startsWith(SITE_URL)).toBe(true);
      const path = url.slice(SITE_URL.length).replace(/[#].*$/, "") || "/";
      expect([url, known.has(path)]).toEqual([url, true]);
    }
  });

  it("advertises nothing that is off, outside the list that says so", () => {
    const text = llmsTxt();
    const [before, after] = text.split("## Not available on this site");
    const rest = after.slice(after.indexOf("## Source"));
    expect(claimHits(before + rest, "llms.txt")).toEqual([]);
    expect(r3Hits(text, "llms.txt")).toEqual([]);
  });

  it("catches an offer of sign-in, sync, the tutor or reminder emails, in either language, but not a negation", () => {
    const offer = "Sign in to sync your progress across devices, and ask the AI tutor any question. We send review reminder emails.";
    const hits = claimHits(offer, "mutation");
    for (const k of ["auth", "sync", "tutor", "reviewEmails"]) expect(hits.join("\n")).toContain(`offers ${k}`);
    const oferta = "Inicia sesión para sincronizar tu progreso entre dispositivos, pregúntale al tutor y recibe correos de recordatorio.";
    expect(claimHits(oferta, "mutation:es").length).toBeGreaterThanOrEqual(4);
    // The same words, negated in their clause, are not an offer.
    expect(claimHits("Progress does not sync between devices. No reminder emails are sent. You cannot sign in.", "negated")).toEqual([]);
    // And the generated file carries none of them outside its list (the mutation once passed this suite).
    const text = llmsTxt();
    expect(claimHits(text.replace("## Browser-only tools", `${offer}\n\n## Browser-only tools`).split("## Not available")[0], "llms.txt+mutation")).not.toEqual([]);
  });

  it("lists every backend that is off as a negation", () => {
    const section = llmsTxt().split("## Not available on this site\n\n")[1].split("\n\n")[0].split("\n");
    expect(section).toHaveLength(6);
    for (const line of section) expect(line).toMatch(/\b(not|no|nothing)\b/i);
  });

  it("documents the tutor only while it answers questions", () => {
    const off = llmsTxt();
    expect(off).not.toContain("x-tutor-auth");
    // An address alone is not a tutor: the site has no panel and no metered copy.
    process.env.NEXT_PUBLIC_TUTOR_URL = "https://tutor.example/";
    expect(llmsTxt()).toBe(off);
    process.env.NEXT_PUBLIC_TUTOR_METERED = "1";
    expect(llmsTxt()).toBe(off);

    process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID = "us-east-2_Pool";
    process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID = "client";
    process.env.NEXT_PUBLIC_COGNITO_DOMAIN = "auth.example.com";
    process.env.NEXT_PUBLIC_AWS_REGION = "us-east-2";
    const on = llmsTxt();
    expect(on).not.toContain("- The lesson tutor does not answer questions.");
    const section = on.split("## The lesson tutor\n\n")[1].split("\n\n")[0];
    // Everything a caller needs, and each value is the server's own.
    for (const part of ["https://tutor.example/", "x-tutor-auth", "x-amz-content-sha256", "status", "requestId", String(MAX_QUESTION_CHARS), TUTOR_META_SENTINEL, TUTOR_ERROR_SENTINEL, "https://learn.quantumdev.io/login?next=/learn/"]) {
      expect(section).toContain(part);
    }
    for (const code of Object.keys(TUTOR_CODES)) expect(section).toContain(`\`${code}\``);
    expect(section).not.toContain("{{");
    expect(r3Hits(section, "llms.txt")).toEqual([]);
  });

  it("does not deny the credits its own tutor charges while the store is closed", () => {
    process.env.NEXT_PUBLIC_TUTOR_URL = "https://tutor.example/";
    process.env.NEXT_PUBLIC_TUTOR_METERED = "1";
    process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID = "us-east-2_Pool";
    process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID = "client";
    process.env.NEXT_PUBLIC_COGNITO_DOMAIN = "auth.example.com";
    process.env.NEXT_PUBLIC_AWS_REGION = "us-east-2";
    const lines = { en: unavailableLines("en"), es: unavailableLines("es") };
    expect(llmsTxt()).toContain(`- ${lines.en.find((l) => /plans/i.test(l))}`);
    expect(lines.en.join("\n")).not.toMatch(/no plans|no .*credits|nothing is for sale/i);
    expect(lines.en.join("\n")).toMatch(/plans and top-ups are not on sale/i);
    expect(lines.es.join("\n")).not.toMatch(/no hay planes|no hay .*créditos|no hay nada a la venta/i);
    expect(lines.es.join("\n")).toMatch(/planes y las recargas no están a la venta/i);
    for (const line of lines.en) expect(line).toMatch(/\b(not|no|nothing)\b/i);

    process.env.NEXT_PUBLIC_BILLING_URL = "https://billing.example.com";
    process.env.NEXT_PUBLIC_SALES_OPEN = "1";
    expect(unavailableLines("en").join("\n")).not.toMatch(/on sale|for sale/i);
  });

  it("names panel controls that exist", () => {
    const panel = readFileSync(join(__dirname, "../../src/components/ask-tutor.tsx"), "utf8");
    for (const locale of ["en", "es"] as const) {
      const ids = agentT(locale, "agent.tutorApi.panel", { trigger: `#${TUTOR_TRIGGER_ID}` }).match(/#ask-tutor-[a-z-]+/g) ?? [];
      expect(ids.length).toBeGreaterThanOrEqual(8);
      for (const id of ids) {
        if (id !== `#${TUTOR_TRIGGER_ID}`) expect(panel).toContain(`id="${id.slice(1)}"`);
      }
    }
  });

  it("keeps saying nothing is for sale until the store opens, whatever else is on", () => {
    // Billing needs accounts, so those are on throughout.
    const forSale = "- Nothing is for sale: there are no plans, credits or payments.";
    Object.assign(process.env, ACCOUNTS);
    expect(llmsTxt()).toContain(forSale);
    Object.assign(process.env, BILLING);
    expect(llmsTxt()).toContain(forSale);
    expect(llmsTxt()).not.toMatch(/\?plan=|Buy /);
    Object.assign(process.env, STORE);
    expect(llmsTxt()).not.toContain(forSale);
  });

  it("says nothing about accounts while sign-in is off, whatever else is set", () => {
    const off = llmsTxt();
    process.env.NEXT_PUBLIC_BILLING_URL = BILLING.NEXT_PUBLIC_BILLING_URL;
    process.env.NEXT_PUBLIC_SALES_OPEN = "1";
    process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT = "1";
    expect(llmsTxt()).toBe(off);
    expect(off).not.toContain("## Using a QDEV account");
    expect(off).toContain("No account is needed; progress stays in the browser you use.");
  });

  it("with sign-in on, says how to sign in and out, delete and close, and nothing about plans", () => {
    Object.assign(process.env, ACCOUNTS);
    const text = llmsTxt();
    const section = text.split("## Using a QDEV account\n\n")[1].split("\n## ")[0];
    expect(section).toContain(`${SITE_URL}/login?next=%2Fworkspace`);
    expect(section).toContain("https://quantumdev.io/account/?from=learn#sign-up");
    expect(section).toContain("https://quantumdev.io/account/#settings-close");
    for (const id of ["sign-in-with-qdev", "create-qdev-account", "add-earlier-progress", "remove-earlier-progress", "account-sign-out", "delete-learn-data", "delete-signed-out-progress", "close-qdev-account"]) {
      expect(section).toContain(`\`${id}\``);
    }
    // The person types the password and pays.
    expect(section).toMatch(/belong to the person/);
    expect(section).not.toMatch(/plan|credits|Stripe/i);
    expect(section).not.toContain("agent.account");
    expect(text).toContain("No account is needed; progress stays in the browser you use.");
    expect(text).not.toContain("Accounts and sign-in are not open.");
  });

  it("with billing on and the store closed, says how to read and cancel a plan, not how to buy one", () => {
    Object.assign(process.env, BILLING);
    const text = llmsTxt();
    expect(text).toContain(`[Check the plan and the credits](${SITE_URL}/workspace#billing)`);
    expect(text).toContain(`[Cancel a plan or change the card](${SITE_URL}/workspace#billing): press "Manage billing"`);
    expect(text).toMatch(/Close the QDEV account.*ends a Learn plan at once.*unused credits are lost, bought ones included/);
    expect(text).not.toMatch(/\?plan=|Buy /);
  });

  it("with the store open, links each plan by its own address and leaves paying to the person", () => {
    Object.assign(process.env, STORE);
    const text = llmsTxt();
    for (const [id, name] of [["plus", "Plus"], ["pro", "Pro"]]) {
      expect(text).toContain(`[Buy ${name}](${SITE_URL}/pricing?plan=${id})`);
      expect(text).toContain(`"Get ${name}"`);
      expect(text).toContain(`\`plan-${id}\``);
    }
    expect(text).toMatch(/the person enters their own email address and card/);
    expect(r3Hits(text, "llms.txt")).toEqual([]);
  });

  it("says where progress is kept, and what asks for an account, as the build has it", () => {
    Object.assign(process.env, ACCOUNTS, { NEXT_PUBLIC_SYNC_URL: "https://sync.example.com" });
    expect(llmsTxt()).toContain("also kept with the QDEV account of someone who signs in");
    expect(llmsTxt()).not.toContain("with no server behind them");
    process.env.NEXT_PUBLIC_REQUIRE_ACCOUNT = "1";
    expect(llmsTxt()).not.toContain("No account is needed;");
    expect(llmsTxt()).toContain("asks for a free QDEV account");
  });

  it("is served as plain text", async () => {
    const res = GET();
    expect(res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await res.text()).toBe(llmsTxt());
  });
});
