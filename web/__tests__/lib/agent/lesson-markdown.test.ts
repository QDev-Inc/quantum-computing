/**
 * Every lesson as markdown, in both languages: one quoted block per check,
 * each anchored where the page anchors it, every heading of the guide, no
 * link left pointing into the repository, and the guide's prose word for word.
 */
import { lessonMarkdown } from "@/lib/agent/lesson-markdown";
import { fenceMarkdown, fenceText } from "@/lib/agent/fence-text";
import { guideFences } from "@/lib/agent/guide-fences";
import { checkAnchorId, fenceCardIds, isCheckFence } from "@/lib/lesson-checks";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import { sectionCheckIds } from "@/lib/check-map";
import { GUIDES } from "../../_support/guides";

const SITE = "https://learn.quantumdev.io";

/** Link targets with their URLs dropped, so two texts compare on words alone. */
const dropUrls = (s: string) => s.replace(/\]\([^)]*\)/g, "]()").replace(/^(\s*\[[^\]]+\]:\s*)\S+/gm, "$1");
const words = (s: string) => s.split(/\s+/).filter(Boolean);

describe.each(GUIDES.map((g) => [g.file, g] as const))("%s", (_file, guide) => {
  let md = "";
  beforeAll(async () => {
    md = (await lessonMarkdown(guide.slug, guide.locale))!;
  });

  it("opens with its title, canonical URL, language and the other language's copy", () => {
    const head = md.split("\n").slice(0, 6).join("\n");
    expect(head).toMatch(/^# \S/);
    expect(head).toContain(`${SITE}/learn/${guide.slug}`);
    expect(head).toMatch(new RegExp(`: ${guide.locale}$`, "m"));
    const other = guide.locale === "es" ? `${SITE}/learn/${guide.slug}/index.md` : `${SITE}/es/learn/${guide.slug}/index.md`;
    expect(head).toContain(other);
  });

  it("tells a Spanish reader that the lesson page shows English until Español is chosen", () => {
    const header = md.split("\n\n").slice(0, 2).join("\n\n");
    if (guide.locale === "es") expect(header).toMatch(/Español/);
    else expect(header).not.toMatch(/Español/);
  });

  it("has one quoted block per check, anchored as the page anchors it, with the section's card ids in order", () => {
    const fences = guideFences(guide.text).filter((f) => isCheckFence(f.lang));
    const anchors = [...md.matchAll(/^<a id="(check-[^"]+)"><\/a>$/gm)].map((m) => m[1]);
    expect(anchors).toEqual(fences.map((f) => checkAnchorId(fenceCardIds(f.lang, f.body)[0])));
    const heads = md.match(/^> \*\*(Check|Comprobación) · /gm) ?? [];
    expect(heads).toHaveLength(fences.length);
    const ids = fences.flatMap((f) => fenceCardIds(f.lang, f.body));
    expect(ids).toEqual(sectionCheckIds(guide.slug));
    for (const id of ids) expect(md).toContain(`curriculum-answers.json#${id}`);
  });

  it("keeps every ## heading of the guide", () => {
    const inFence = new Set(guideFences(guide.text).flatMap((f) => Array.from({ length: f.end - f.start + 1 }, (_, i) => f.start + i)));
    const headings = guide.text.split("\n").filter((l, i) => !inFence.has(i) && /^## /.test(l));
    expect(headings.length).toBeGreaterThan(0);
    for (const h of headings) expect(md.split("\n")).toContain(h);
  });

  it("leaves no repository-relative link", () => {
    const targets = [...md.matchAll(/\]\(([^)\s]+)/g)].map((m) => m[1]);
    expect(targets.filter((href) => !/^(https?:|#|mailto:)/.test(href))).toEqual([]);
  });

  it("is the guide's prose word for word once the widget blocks are taken out", () => {
    const lessonUrl = `${SITE}/learn/${guide.slug}`;
    const answersUrl = `${SITE}${guide.locale === "es" ? "/es" : ""}/curriculum-answers.json`;
    let stripped = md;
    const fences = guideFences(guide.text);
    for (const f of fences.filter((x) => WIDGET_LANGS.has(x.lang))) {
      stripped = stripped.replace(fenceMarkdown(fenceText(f.lang, f.body, guide.locale), lessonUrl, guide.locale, answersUrl), "");
    }
    // The header and the two closing lists are this file's own. The header
    // is the title and one paragraph (a Spanish copy adds the page-language
    // line to it), so it ends at the first blank line after the title.
    const all = stripped.split("\n");
    const headerEnd = all.indexOf("", 2);
    const body = all.slice(headerEnd).join("\n").replace(/\n## (Notebooks|Glossary terms in this lesson|Términos del glosario en esta lección)\n[\s\S]*$/, "");
    const lines = guide.text.split("\n");
    const kept: string[] = [];
    let at = lines.findIndex((l) => /^# /.test(l)) + 1;
    for (const f of fences.filter((x) => WIDGET_LANGS.has(x.lang))) {
      kept.push(...lines.slice(at, f.start));
      at = f.end + 1;
    }
    kept.push(...lines.slice(at));
    expect(words(dropUrls(body))).toEqual(words(dropUrls(kept.join("\n"))));
  });
});
