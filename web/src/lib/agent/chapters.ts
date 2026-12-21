/**
 * A lesson's chapters as the page draws them: the GUIDE run through the same
 * plugin list MarkdownRenderer uses (lesson-pipeline.ts), ending in
 * rehypeChapters, and read back from the attributes it stamps. The numbers
 * (minutes, interactive count, checks) are the page's own.
 *
 * ESM-only underneath (unified), so it runs at build — in route handlers and
 * pages — and never in the CommonJS jest runtime; curriculum.ts takes the
 * reader as a parameter for that reason.
 */
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import type { Element, ElementContent, Root, RootContent } from "hast";
import type { Locale } from "@/i18n/types";
import { LESSON_REMARK_PLUGINS, lessonRehypePlugins } from "@/lib/lesson-pipeline";
import { buildLineSlugMap } from "@/lib/extract-headings";
import { parseChapterChecks } from "@/lib/lesson-checks";
import type { ChapterInfo } from "./curriculum";

/** Text of a node, with a KaTeX expression written back as $tex$. */
function textOf(node: ElementContent | RootContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  const cls = node.properties?.className;
  if (Array.isArray(cls) && cls.includes("katex")) {
    const tex = findTex(node);
    return tex === null ? "" : `$${tex}$`;
  }
  return node.children.map(textOf).join("");
}

function findTex(node: Element): string | null {
  for (const child of node.children) {
    if (child.type !== "element") continue;
    if (child.tagName === "annotation" && child.properties?.encoding === "application/x-tex") {
      return child.children.map((c) => (c.type === "text" ? c.value : "")).join("");
    }
    const inner = findTex(child);
    if (inner !== null) return inner;
  }
  return null;
}

export async function renderChapters(markdown: string, sectionDir: string, locale: Locale): Promise<ChapterInfo[]> {
  const processor = unified()
    .use(remarkParse)
    .use(LESSON_REMARK_PLUGINS)
    // react-markdown's own setting, so raw HTML is carried the same way.
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(lessonRehypePlugins(sectionDir, locale));
  const tree = (await processor.run(processor.parse(markdown))) as Root;
  const slugs = buildLineSlugMap(markdown);
  const out: ChapterInfo[] = [];
  const walk = (nodes: Array<ElementContent | RootContent>) => {
    for (const node of nodes) {
      if (node.type !== "element") continue;
      if (node.tagName === "lesson-chapter") {
        const heading = node.children[0];
        const line = heading?.type === "element" ? heading.position?.start.line : undefined;
        const p = node.properties ?? {};
        out.push({
          anchor: (line != null ? slugs.get(line) : undefined) ?? "",
          title: heading ? textOf(heading).trim() : "",
          minutes: Number(p.dataMinutes),
          interactive: Number(p.dataWidgets),
          checks: parseChapterChecks(p.dataChecks).map((c) => c.id),
        });
        continue;
      }
      walk(node.children);
    }
  };
  walk(tree.children);
  return out;
}
