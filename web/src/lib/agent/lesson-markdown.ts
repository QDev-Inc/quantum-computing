/**
 * A lesson as one markdown file, in English or Spanish, built from the same
 * GUIDE text the page renders (lib/content.ts).
 *
 * The prose is the guide's own, word for word, math kept as $TeX$. Links a
 * guide writes for GitHub become absolute site URLs: another guide becomes
 * its lesson, a notebook its lab URL, a glossary path its term page. Each
 * widget fence becomes its text form (fenceMarkdown): the question and the
 * hints, an anchor matching the page's, and the two links an agent needs,
 * where to answer it and where the reference answer is for after an attempt.
 * After the prose come the lesson's notebooks and its glossary terms.
 *
 * Served at /learn/<slug>/index.md and /es/learn/<slug>/index.md.
 */
import type { Locale } from "@/i18n/types";
import { getContent } from "@/lib/content";
import { getSectionBySlug } from "@/lib/sections";
import { linkedSection, sectionName } from "@/lib/lesson-links";
import { getRepoUrl, notebookPathFilename } from "@/lib/manifest";
import { extractHeadings } from "@/lib/extract-headings";
import { practiceIn } from "@/lib/lesson-outline";
import { termSlug, termsInSection, type SectionSlug } from "@/lib/glossary";
import { GLOSSARY_TERM_ES } from "@/lib/glossary-es";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import { agentT } from "@/lib/agent/agent-dict";
import { fenceMarkdown, fenceText } from "./fence-text";
import { guideFences } from "./guide-fences";
import {
  abs,
  answersPath,
  glossaryTermPath,
  lessonMarkdownPath,
  lessonPath,
  notebookDownloadPath,
  notebookLabPath,
  notebookSourceUrl,
} from "./urls";

/**
 * Point a guide's link at the site. Returns the href unchanged when it is
 * already absolute, an in-page anchor or a mail link.
 */
export function absoluteHref(href: string, dirName: string): string {
  if (/^([a-z][a-z0-9+.-]*:|#)/i.test(href)) return href;
  const section = linkedSection(href);
  if (section) {
    const hash = href.includes("#") ? href.slice(href.indexOf("#")) : "";
    return abs(`${lessonPath(section.slug)}${hash}`);
  }
  const notebook = notebookPathFilename(href, dirName);
  if (notebook) return abs(notebookLabPath(dirName, notebook));
  const glossary = /^\/?(?:es\/)?glossary\/([a-z0-9-]+)\/?$/.exec(href);
  if (glossary) return abs(href.startsWith("/") ? href : `/${href}`);
  if (href.startsWith("/")) return abs(href);
  // Anything else is a file in the repository: link it on GitHub.
  return href;
}

/** Rewrite the inline and reference links of a run of prose (never inside code). */
export function rewriteLinks(prose: string, dirName: string, repoBlob: (path: string) => string): string {
  const fix = (href: string) => {
    const out = absoluteHref(href, dirName);
    return out === href && !/^([a-z][a-z0-9+.-]*:|#)/i.test(href) ? repoBlob(href) : out;
  };
  // Split off inline code spans so a link-shaped string inside one is left alone.
  return prose
    .split(/(`+[^`]*`+)/g)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/\]\(\s*<?([^)\s>]+)>?(\s+"[^"]*")?\s*\)/g, (_m, href: string, title = "") => `](${fix(href)}${title})`)
            .replace(/^(\s*\[[^\]]+\]:\s*)(\S+)/gm, (_m, lead: string, href: string) => `${lead}${fix(href)}`),
    )
    .join("");
}

export interface LessonMarkdownOptions {
  /** Override the guide text (tests). */
  guide?: string;
}

/** The lesson's markdown copy, or null for an unknown lesson. */
export async function lessonMarkdown(slug: string, locale: Locale, opts: LessonMarkdownOptions = {}): Promise<string | null> {
  const section = getSectionBySlug(slug);
  if (!section) return null;
  const content = await getContent(slug);
  if (!content) return null;
  const guide = opts.guide ?? (locale === "es" ? content.markdownEs : content.markdown);
  const t = (key: string) => agentT(locale, key);
  const other: Locale = locale === "es" ? "en" : "es";
  const lessonUrl = abs(lessonPath(slug));
  const answersUrl = abs(answersPath(locale));
  const repo = (path: string) => {
    const clean = path.replace(/^\.\//, "");
    const joined = clean.startsWith("../") ? clean.replace(/^(\.\.\/)+/, "") : `${section.dirName}/${clean}`;
    return `${getRepoUrl()}/blob/main/${joined}`;
  };

  const lines = guide.split("\n");
  const h1 = lines.findIndex((l) => /^# /.test(l));
  const title = h1 >= 0 ? lines[h1].slice(2).trim() : sectionName(slug, section.title, locale);

  // Walk the guide: prose runs get their links rewritten, widget fences become
  // their text form, every other fence is kept byte for byte.
  const fences = guideFences(guide);
  const out: string[] = [];
  let at = h1 >= 0 ? h1 + 1 : 0;
  const flushProse = (until: number) => {
    if (until > at) out.push(rewriteLinks(lines.slice(at, until).join("\n"), section.dirName, repo));
  };
  for (const f of fences) {
    if (f.start < at) continue;
    flushProse(f.start);
    if (WIDGET_LANGS.has(f.lang)) {
      out.push(fenceMarkdown(fenceText(f.lang, f.body, locale), lessonUrl, locale, answersUrl));
    } else {
      out.push(lines.slice(f.start, f.end + 1).join("\n"));
    }
    at = f.end + 1;
  }
  flushProse(lines.length);

  const header = [
    `# ${title}`,
    "",
    `${t("agent.md.canonical")}: ${lessonUrl}`,
    `${t("agent.md.language")}: ${locale}`,
    `${t("agent.md.otherLanguage")}: ${abs(lessonMarkdownPath(slug, other))}`,
    // A lesson has one URL; it renders in the language chosen in its header
    // menu, never the OS's. A Spanish reader sent there needs to know.
    // It closes the header paragraph, which site.json's description skips.
    ...(locale === "es" ? [t("agent.pageLanguage")] : []),
  ];

  const practice = practiceIn(section.dirName, content.markdown, guide === content.markdownEs ? guide : content.markdown);
  const headings = extractHeadings(guide);
  const notebooks = content.notebooks.map((nb) => {
    const name = nb.title ?? nb.filename;
    const chapter = headings.find((h) => h.slug === practice.get(nb.filename));
    const size = [
      `${t("agent.md.exercises")}: ${nb.exercises ?? 0}`,
      `${t("agent.md.about")} ${nb.minutes ?? 0} min`,
      ...(chapter ? [`${t("agent.md.practises")} [${chapter.text}](${lessonUrl}#${chapter.slug})`] : []),
    ].join(" · ");
    return `- **${name}** (\`${nb.filename}\`) · ${size} · ${t("agent.md.runsInBrowser")}: ${nb.browserRunnable ? t("agent.md.yes") : t("agent.md.no")} · [${t("agent.md.openInLab")}](${abs(notebookLabPath(section.dirName, nb.filename))}) · [${t("agent.md.download")}](${abs(notebookDownloadPath(section.dirName, nb.filename))}) · [${t("agent.md.source")}](${notebookSourceUrl(section.dirName, nb.filename)})`;
  });
  const terms = termsInSection(slug as SectionSlug).map((term) => {
    const name = locale === "es" ? (GLOSSARY_TERM_ES[term.term] ?? term.term) : term.term;
    return `- [${name}](${abs(glossaryTermPath(termSlug(term.term), locale))})`;
  });

  const tail: string[] = [];
  if (notebooks.length) tail.push(`## ${t("agent.md.notebooks")}`, "", ...notebooks, "");
  if (terms.length) tail.push(`## ${t("agent.md.glossary")}`, "", ...terms, "");

  return `${header.join("\n")}\n${out.join("\n").replace(/\s+$/, "")}\n\n${tail.join("\n")}`.replace(/\n{3,}/g, "\n\n").replace(/\s*$/, "\n");
}
