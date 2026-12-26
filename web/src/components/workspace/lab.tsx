"use client";

import { useRef, useState } from "react";
import { Panel } from "./panel";
import { getRepoUrl } from "@/lib/manifest";
import { openNotebookForViewport } from "@/lib/notebook-launch";
import { labIntentHandlers } from "@/lib/lab-prefetch";
import type { WorkspaceSection } from "@/lib/workspace";
import { sectionShort, useLocale } from "@/i18n";
import { NOTEBOOK_LANGUAGE, NotebookLanguageBadge } from "../notebook-language-badge";

/**
 * Z3 — THE LAB, the IDEATE surface: the JupyterLite notebooks that are the platform's
 * whole moat, and which /workspace never linked to. Section chips are a real radiogroup
 * (roving tabindex, arrow-key navigation — not clickable divs), each tinted the
 * section's hue; below them, a hairline list of THAT module's browser-runnable
 * notebooks. The header count is computed and honest. 06-hybrid-jobs (0 runnable)
 * renders an honest empty row + a GitHub link, never a dead panel.
 */
export function Lab({
  sections,
  runnableTotal,
}: {
  sections: WorkspaceSection[];
  runnableTotal: number;
}) {
  const { t, locale } = useLocale();
  const [selected, setSelected] = useState(0);
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const active = sections[selected];

  const move = (next: number) => {
    const i = (next + sections.length) % sections.length;
    setSelected(i);
    chipRefs.current[i]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        e.preventDefault();
        move(i + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        e.preventDefault();
        move(i - 1);
        break;
      case "Home":
        e.preventDefault();
        move(0);
        break;
      case "End":
        e.preventDefault();
        move(sections.length - 1);
        break;
    }
  };

  return (
    <Panel
      title={t("workspaceUi.theLab")}
      id="ws-lab"
      sub={t("workspaceUi.runInBrowser", { count: runnableTotal })}
    >
      {/* The chips are the one wide element in this column — they scroll within their
          own track so the page body never scrolls horizontally. */}
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div role="radiogroup" aria-label={t("workspaceUi.sectionGroup")} className="flex gap-2">
          {sections.map((s, i) => {
            // Chip label: the module's short name in the reader's language
            // (`sections.<slug>.short`). A module without one falls back to its
            // title cut at the colon.
            const label = sectionShort(t, s.slug, s.title);
            const short = `${String(s.index).padStart(2, "0")} ${label}`;
            // WCAG 2.5.3 Label in Name: the accessible name must CONTAIN the
            // visible text, so it starts with the chip's own words and then
            // gives the full title. Where the chip already shows the whole
            // title there is nothing to add, and saying it twice is noise.
            // The tooltip is the same expression so the two cannot drift.
            const accessibleName = label === s.title ? short : `${short} — ${s.title}`;
            const on = i === selected;
            return (
              <button
                key={s.slug}
                ref={(el) => {
                  chipRefs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                title={accessibleName}
                aria-label={accessibleName}
                onClick={() => setSelected(i)}
                onKeyDown={(e) => onKeyDown(e, i)}
                className={`shrink-0 whitespace-nowrap rounded-chip border px-2.5 py-1 text-xs font-semibold interactive focus-ring ${
                  on
                    ? "border-(--border-accent) bg-(--surface-accent-subtle) text-(--text-primary)"
                    : "border-(--bd) text-(--text-secondary)"
                }`}
              >
                {short}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 border-t border-(--bd) pt-1">
        {active.runnable.length > 0 ? (
          <ul className="flex flex-col text-sm">
            {active.runnable.map((nb) => (
              <li
                key={nb.filename}
                className="flex items-center gap-3 border-t border-(--bd) py-2 first:border-t-0"
              >
                <span className="min-w-[1.4rem] shrink-0 font-semibold tabular-nums text-caption">
                  {nb.index}
                </span>
                {/* The notebooks are written in English: marked as such for a
                    screen reader, and with the EN badge for everyone, when
                    the reader's language is another. */}
                <span
                  lang={locale !== NOTEBOOK_LANGUAGE ? NOTEBOOK_LANGUAGE : undefined}
                  className="min-w-0 flex-1 truncate capitalize text-(--text-body)"
                >
                  {nb.label}
                </span>
                <NotebookLanguageBadge className="shrink-0" />
                {/* The same click-time choice as the lesson's notebook card: the
                    single-document Notebook app on a phone, the full lab on a
                    wider screen (notebook-launch.ts). */}
                <a
                  href={nb.href}
                  onClick={openNotebookForViewport}
                  {...labIntentHandlers}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-xs font-semibold text-accent-dark interactive focus-ring rounded-control"
                  aria-label={t("workspaceUi.openNotebookAria", { label: nb.label })}
                >
                  {t("workspaceUi.openNotebook")}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-2 text-sm text-caption">
            {t("workspaceUi.noRunnable")}{" "}
            <a
              href={`${getRepoUrl()}/tree/main/${active.dirName}/notebooks`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-accent-dark interactive focus-ring rounded-control"
            >
              {t("workspaceUi.viewOnGithub")}
            </a>
          </p>
        )}
      </div>
    </Panel>
  );
}
