"use client";

import Link from "next/link";
import { Panel } from "./panel";
import type { WorkspaceSection } from "@/lib/workspace";
import { showsChecks } from "@/lib/check-progress";
import { useLocale } from "@/i18n";

/**
 * Z4 — THE MAP, the PLAN surface. Seven dense rows, not marketing cards: a 3px hue
 * rail, zero-padded index, the FULL module title (truncated visually, but the full
 * string is the link's accessible name), notebook + browser-runnable counts, and a
 * status WORD + glyph — never colour alone. The whole row is the Link. An "in progress"
 * state is not derivable today (no signal exists), so there are exactly two honest
 * states, never a faked third.
 */
export function CurriculumMap({
  sections,
  sectionsDone,
}: {
  sections: WorkspaceSection[];
  sectionsDone: number;
}) {
  const { t } = useLocale();
  return (
    <Panel
      title={t("workspaceUi.curriculum")}
      id="ws-map"
      sub={t("workspaceUi.modulesComplete", { done: sectionsDone, total: sections.length })}
      bodyClassName="px-5 pb-4 pt-2"
    >
      <ul className="flex flex-col">
        {sections.map((s) => (
          <li key={s.slug}>
            <Link
              href={`/learn/${s.slug}`}
              // The status in the name is the word the row shows, in the
              // reader's language, so the name contains the visible text.
              aria-label={
                `${s.title} — ${t(s.done ? "sidebar.completed" : "common.open")}` +
                (showChecks(s) ? `. ${t("sidebar.checksSr", s.checks)}` : "")
              }
              className="relative flex items-center gap-3 border-t border-(--bd) py-2.5 pl-3.5 interactive focus-ring rounded-control [li:first-child_&]:border-t-0"
            >
              {/* A rule at the row's edge: ink once the module is done. The
                  status word at the right says the same thing. */}
              <span
                aria-hidden="true"
                className={`absolute inset-y-2 left-0 w-px ${
                  s.done ? "bg-(--text-primary)" : "bg-(--border-strong)"
                }`}
              />
              <span className="min-w-[1.4rem] shrink-0 text-sm font-semibold tabular-nums text-caption">
                {String(s.index).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1">
                <span title={s.title} className="block truncate text-sm text-(--text-primary)">
                  {s.title}
                </span>
                {/* What was answered, beside the reading mark at the right:
                    "done" means the chapters were read. */}
                {showChecks(s) && (
                  <span data-section-checks className="block">
                    <span aria-hidden="true" className="mono-label tabular-nums">
                      {t("sidebar.checks", s.checks)}
                    </span>
                  </span>
                )}
              </span>
              <span className="hidden shrink-0 text-xs tabular-nums text-caption sm:inline">
                {t("workspaceUi.notebookCounts", { total: s.notebookCount, runnable: s.runnableCount })}
              </span>
              <Status done={s.done} />
            </Link>
          </li>
        ))}
      </ul>
      {/* The two words, said once where a count is on show. */}
      {sections.some(showChecks) && (
        <p data-checks-help className="mt-3 border-t border-(--bd) pt-3 text-xs leading-relaxed text-caption">
          {t("sidebar.checksHelp")}
        </p>
      )}
    </Panel>
  );
}

/** The sidebar's rule: a section's checks are counted once it has been started. */
function showChecks(s: WorkspaceSection): boolean {
  return showsChecks(s.checks, s.done || s.chaptersRead > 0);
}

function Status({ done }: { done: boolean }) {
  const { t } = useLocale();
  if (!done) {
    return <span className="shrink-0 text-xs font-semibold text-caption">{t("common.open")}</span>;
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-dark">
      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
      {t("sidebar.completed")}
    </span>
  );
}
