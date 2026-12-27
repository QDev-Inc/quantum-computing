import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSections, getSectionBySlug } from "@/lib/sections";
import { getContent, getContentSummary } from "@/lib/content";
import { articleMetadata, truncateAtWord } from "@/lib/seo";
import { Sidebar } from "@/components/sidebar";
import { LessonBody } from "@/components/lesson-body";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { extractHeadings, lineSlugMapFrom } from "@/lib/extract-headings";
import { SITE_NAME } from "@/lib/site";
import { LESSON_CONTENT_ID } from "@/lib/layout-regions";
import { lessonMarkdownPath } from "@/lib/agent/urls";
import { renderChapters } from "@/lib/agent/chapters";
import { lessonOutline } from "@/lib/lesson-outline";
import { jsonLdScript, lessonJsonLd } from "@/lib/agent/json-ld";
import { feedbackFor } from "@/lib/feedback/questions";

interface PageProps {
  params: Promise<{ section: string }>;
}

export function generateStaticParams() {
  return getSections().map((s) => ({ section: s.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { section: slug } = await params;
  const section = getSectionBySlug(slug);
  if (!section) return { title: "Not Found" };
  // Describe the lesson with its own opening prose (the same summary the home
  // curriculum cards show), truncated to meta-description length.
  const summary = await getContentSummary(slug);
  const description = summary
    ? truncateAtWord(summary, 155)
    : `${section.title}: hands-on lessons and runnable notebooks in the ${SITE_NAME} curriculum.`;
  const meta = articleMetadata({
    title: `${section.title} — ${SITE_NAME}`,
    ogTitle: section.title,
    description,
    path: `/learn/${section.slug}`,
  });
  return {
    ...meta,
    // The lesson as markdown (lib/agent/lesson-markdown.ts). The Spanish copy
    // is linked from the page body, as a <link> React hoists into the head.
    alternates: {
      ...meta.alternates,
      types: { "text/markdown": lessonMarkdownPath(section.slug, "en") },
    },
    // Lessons stay out of search indexes until the founder decides otherwise
    // (item 25). Nothing walls them off: the whole lesson is in the exported
    // page and its markdown copy. `follow` lets a crawler reach the glossary
    // through a lesson's links; nothing new is indexed by it.
    robots: { index: false, follow: true },
  };
}

export default async function SectionPage({ params }: PageProps) {
  const { section: slug } = await params;
  const section = getSectionBySlug(slug);
  if (!section) notFound();

  const content = await getContent(slug);
  if (!content) notFound();


  // Both GUIDEs are rendered HERE, on the server, at build — markdown, KaTeX and
  // syntax highlighting resolved once per locale. The client <LessonBody> only
  // picks which finished tree to show, so react-markdown and its four plugins
  // never reach the browser; rendering them from inside that client shell is
  // what loaded a 384 KB KaTeX chunk on every lesson page. The outline is
  // extracted here too and handed down: the renderer needs the line→slug map to
  // stamp heading ids, the table of contents needs the same headings, and
  // deriving both from one scan per locale keeps the two from drifting apart.
  const headingsEn = extractHeadings(content.markdown);
  const headingsEs = extractHeadings(content.markdownEs);
  // The same chapter reading curriculum.json uses, so the two agree on minutes.
  const chapters = await renderChapters(content.markdown, section.dirName, "en");
  const chaptersEs = await renderChapters(content.markdownEs, section.dirName, "es");
  const jsonLd = lessonJsonLd({
    slug,
    title: section.title,
    description: (await getContentSummary(slug)) ?? section.title,
    minutes: chapters.reduce((n, c) => n + c.minutes, 0),
    dirName: section.dirName,
    notebooks: content.notebooks,
  });

  return (
    <div className="flex">
      <link rel="alternate" type="text/markdown" hrefLang="es" href={lessonMarkdownPath(slug, "es")} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      <div id={LESSON_CONTENT_ID} className="min-w-0 flex-1 lg:ml-72">
        <LessonBody
          slug={slug}
          sectionDir={section.dirName}
          bodyEn={
            <MarkdownRenderer
              content={content.markdown}
              lineSlugs={lineSlugMapFrom(headingsEn)}
              sectionDir={section.dirName}
            />
          }
          bodyEs={
            <MarkdownRenderer
              content={content.markdownEs}
              lineSlugs={lineSlugMapFrom(headingsEs)}
              sectionDir={section.dirName}
              locale="es"
            />
          }
          outlineEn={lessonOutline(section.dirName, content.markdown, content.markdown, chapters)}
          outlineEs={lessonOutline(section.dirName, content.markdown, content.markdownEs, chaptersEs)}
          headingsEn={headingsEn}
          headingsEs={headingsEs}
          notebooks={content.notebooks}
          feedback={feedbackFor(slug)}
        />
      </div>
      {/* The sidebar renders AFTER the lesson so "Skip to content" lands
          keyboard users in the lesson body, not in front of the same 7-link
          learning-path block on every page turn. Its aside is position:fixed
          (out of flow), so DOM order changes tab order with zero visual
          change. Below lg it is a drawer, opened by the menu button in the
          site header's bar (lesson-menu-button.tsx). */}
      <Sidebar />
    </div>
  );
}
