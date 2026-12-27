"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import { ModuleFeedback } from "@/components/module-feedback";
import { NotebookLink, NOTEBOOK_LANGUAGE } from "@/components/notebook-link";
import { PrevNext } from "@/components/prev-next";
import { SectionProgress } from "@/components/section-progress";
import { TableOfContents } from "@/components/table-of-contents";
import type { Heading } from "@/lib/extract-headings";
import type { NotebookEntry } from "@/lib/content";
import type { FormQuestions } from "@/lib/feedback/questions";
import { sectionTitle, useLocale } from "@/i18n";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { getSectionBySlug } from "@/lib/sections";
import { SITE_NAME } from "@/lib/site";
import { ChaptersProvider, ChaptersUnread, LessonRail, NOTEBOOKS_ANCHOR } from "@/components/lesson-chapters";
import type { OutlineChapter } from "@/lib/lesson-outline";
import { noteLessonOpened } from "@/lib/next-step";
import { useLabNotebooks } from "@/hooks/use-lab-notebooks";
import { LAB_FIRST_START_MB } from "@/lib/lab-prefetch";

interface LessonBodyProps {
  slug: string;
  sectionDir: string;
  /** Server-rendered English GUIDE (markdown, KaTeX and highlighting resolved). */
  bodyEn: ReactNode;
  /** Server-rendered Spanish GUIDE; the page falls back to English when absent. */
  bodyEs: ReactNode;
  /** The chapters each GUIDE renders as, with their minutes and practice notebooks. */
  outlineEn: OutlineChapter[];
  outlineEs: OutlineChapter[];
  /** Outline of the English GUIDE, extracted from the same source the body was rendered from. */
  headingsEn: Heading[];
  /** Outline of the Spanish GUIDE. */
  headingsEs: Heading[];
  notebooks: NotebookEntry[];
  /** This module's feedback questions in both languages; null when it has none. */
  feedback?: FormQuestions | null;
}

/**
 * Client lesson shell: picks the English or Spanish GUIDE from the learner's
 * locale preference so both languages stay fully interactive.
 *
 * It renders neither GUIDE itself. MarkdownRenderer carries react-markdown +
 * remark-gfm + remark-math + rehype-katex + rehype-highlight, and calling it
 * from inside this "use client" module drags that whole pipeline into the
 * browser bundle. It did: until 2026-09-05 these seven lesson pages each loaded
 * TWO chunks for it (the markdown/KaTeX pipeline at 115 KB gz plus highlight.js
 * at 62 KB gz) and, via the same mistake in term-detail.tsx, 89 glossary pages
 * loaded the first one besides. Both locales therefore arrive already rendered,
 * as ReactNode props built by the SERVER page component; the toggle is a swap
 * between two finished trees. Headings come in the same way rather than being
 * re-derived here, since the page has already scanned both GUIDEs to build the
 * renderer's slug maps.
 *
 * THE TRADEOFF, measured rather than asserted (gzipped, same machine, same
 * `npm run build`, base bc6e647 vs this commit):
 *
 *   first load of /learn/01-foundations   204 KB -> 57 KB   (-72%)
 *   first load of /glossary/qubit         121 KB ->  7 KB   (-95%)
 *   total client JS across all chunks     4.13 MB -> 3.54 MB raw
 *
 * The cost is real and lands on the RSC flight segment, which is what the
 * sidebar's TransitionLink actually fetches when a learner moves between
 * lessons. Rendering BOTH locales server-side puts both in that payload:
 * learn/01-foundations.txt goes 22 KB -> 51 KB gz, and the sum over all 126
 * exported pages goes 687 KB -> 1.10 MB gz.
 *
 * That is still the right trade, and the break-even is worth writing down
 * because it is not obvious. The old chunks were SHARED and cached after the
 * first page, so the question is how many pages a session visits before the
 * cached chunk beats the fatter per-page payload. For lessons that break-even
 * is ~6 pages, and there are 7; for glossary terms it is ~137 pages, and there
 * are 89. So only a learner who reads every lesson in one uninterrupted session
 * comes out level, and every shallower visit — which is nearly all of them, and
 * every first impression — is far ahead.
 *
 * If the payload ever becomes the binding constraint, the lever is to stop
 * rendering both locales eagerly, not to move rendering back to the client.
 */
export function LessonBody({
  slug,
  sectionDir,
  bodyEn,
  bodyEs,
  outlineEn,
  outlineEs,
  headingsEn,
  headingsEs,
  notebooks,
  feedback = null,
}: LessonBodyProps) {
  const { locale, t } = useLocale();
  const spanish = locale === "es";
  const body = spanish ? bodyEs : bodyEn;
  const headings = spanish ? headingsEs : headingsEn;
  const outline = spanish ? outlineEs : outlineEn;
  // The two guides carry the same headings in the same order
  // (chapter-anchors.test.ts), so an id in one names a heading in the other.
  const aliases = useMemo(
    () =>
      Object.fromEntries(
        headingsEn.flatMap((h, i) => {
          const twin = headingsEs[i]?.slug;
          return twin && twin !== h.slug ? [[h.slug, twin], [twin, h.slug]] : [];
        }),
      ),
    [headingsEn, headingsEs],
  );
  const notebookTotals = useMemo(
    () => ({
      count: notebooks.length,
      minutes: notebooks.reduce((sum, nb) => sum + (nb.minutes ?? 0), 0),
    }),
    [notebooks],
  );
  // The exported page carries the English title. In another language the tab
  // takes the lesson's title in that language; in English nothing is touched.
  const section = getSectionBySlug(slug);
  useDocumentTitle(
    locale !== "en" && section
      ? `${sectionTitle(t, slug, section.title)} — ${SITE_NAME}`
      : null,
  );
  // Opening a lesson can make it the one the home page and /review lead back
  // to. Arriving at a point inside it (a glossary term, "Re-read" on a card,
  // the placement quiz) is looking something up, and does not.
  useEffect(() => {
    if (!window.location.hash) noteLessonOpened(slug);
  }, [slug]);
  // Read-only: the copies the lab has saved in this browser, for the cards below.
  const saved = useLabNotebooks(
    sectionDir,
    notebooks.filter((nb) => nb.browserRunnable).map((nb) => nb.filename),
  );
  const tracksExercises =
    saved !== null && Object.values(saved).some((status) => status.exercises > 0);

  return (
    // One provider for the lesson and its outline, so the rail can show which
    // chapters are read and open the one a reader picks.
    <ChaptersProvider lesson={slug} outline={outline} notebooks={notebookTotals} aliases={aliases}>
    <LessonRail total={outline.length} />
    <div className="max-w-6xl px-5 md:px-8 py-16 xl:grid xl:grid-cols-[minmax(0,1fr)_14rem] xl:gap-12">
      <div className="mx-auto w-full max-w-3xl xl:mx-0">
        <div>{body}</div>

        {notebooks.length > 0 && (
          <section className="mt-16">
            <div className="flex items-center gap-4 mb-6">
              <h2 id={NOTEBOOKS_ANCHOR} className="font-display text-display-md text-(--ink)">
                {t("lesson.notebooks")}
              </h2>
              <div className="flex-1 h-px bg-(--border-default)" />
            </div>
            {/* Only on a phone, and only where something opens in the browser:
                the notebook app is usable at 390px, but code cells and plots
                read better with room. Said once here rather than on every card. */}
            {notebooks.some((nb) => nb.browserRunnable) && (
              <p className="-mt-3 mb-5 text-sm text-(--text-secondary) md:hidden">
                {t("lesson.notebooksLargerScreen")}
              </p>
            )}
            {/* Before the click, not after it: on a phone plan or a slow link
                this is the difference between waiting and giving up. */}
            {notebooks.some((nb) => nb.browserRunnable) && (
              <p
                data-testid="lab-first-start"
                className="-mt-3 mb-5 text-sm text-(--text-secondary) text-pretty"
              >
                {t("lesson.labFirstStart", { mb: LAB_FIRST_START_MB })}
              </p>
            )}
            {/* The lesson is translated and its notebooks are not. Said once
                here, before the click, and marked on each card. */}
            {locale !== NOTEBOOK_LANGUAGE && (
              <p
                data-testid="notebooks-language-note"
                className="-mt-3 mb-5 text-sm text-(--text-secondary) text-pretty"
              >
                {t("lesson.notebooksInEnglish")}
              </p>
            )}
            {/* The squares on the cards are read from what the lab has saved,
                so they trail the lab. Said once, and only where squares show. */}
            {tracksExercises && (
              <p className="-mt-3 mb-5 text-sm text-(--text-secondary) text-pretty">
                {t("lesson.exerciseResultsLag")}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {notebooks.map((nb) => (
                <NotebookLink
                  key={nb.filename}
                  filename={nb.filename}
                  sectionDir={sectionDir}
                  title={nb.title}
                  browserRunnable={nb.browserRunnable}
                  exercises={nb.exercises}
                  minutes={nb.minutes}
                  status={saved?.[nb.filename]}
                />
              ))}
            </div>
          </section>
        )}

        <div className="mt-16 flex flex-wrap items-center gap-4 border-t border-(--bd) pt-10">
          <SectionProgress slug={slug} />
          <ChaptersUnread />
          <p className="text-sm text-caption">{t("lesson.completionSaved")}</p>
        </div>

        <ModuleFeedback slug={slug} questions={feedback} />

        <div>
          <PrevNext currentSlug={slug} />
        </div>
      </div>

      {headings.length > 0 && (
        <aside className="hidden xl:block">
          <div
            className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-contain"
            style={{ animationDelay: "300ms" }}
          >
            <TableOfContents headings={headings} />
          </div>
        </aside>
      )}
    </div>
    </ChaptersProvider>
  );
}
