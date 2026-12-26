"use client";

import { humanizeNotebook, notebookHref, notebookLinkHref } from "@/lib/manifest";
import { notebookDownloadPath } from "@/lib/agent/urls";
import { openNotebookForViewport } from "@/lib/notebook-launch";
import { labIntentHandlers } from "@/lib/lab-prefetch";
import { CopyButton } from "./copy-button";
import { useLocale } from "@/i18n";
import type { NotebookStatus } from "@/lib/lab-saves";
import { NOTEBOOK_LANGUAGE, NotebookLanguageBadge } from "./notebook-language-badge";

interface NotebookLinkProps {
  filename: string;
  sectionDir: string;
  /** The notebook's own H1, from the content manifest. */
  title?: string;
  browserRunnable?: boolean;
  /** How many exercises it has and about how long it takes, from the manifest. */
  exercises?: number;
  minutes?: number;
  /**
   * What the lab has saved for this notebook in this browser (useLabNotebooks).
   * Absent until it has been read, and on a site built without the lab.
   */
  status?: NotebookStatus;
}

export { NOTEBOOK_LANGUAGE };

/**
 * One square per exercise, in order: filled once its check has passed, hollow
 * until then. The same two forms a read and an unread chapter use.
 */
function ExerciseMarks({ passed }: { passed: boolean[] }) {
  return (
    <span aria-hidden="true" className="flex flex-wrap items-center gap-1">
      {passed.map((done, i) => (
        <span
          key={i}
          data-passed={done}
          className={`inline-block size-2 shrink-0 border border-(--text-primary) ${
            done ? "bg-(--text-primary)" : "bg-transparent"
          }`}
        />
      ))}
    </span>
  );
}

/**
 * One notebook at the foot of a lesson.
 *
 * Laid out in rows so nothing has to share a line with the title: the title
 * (the notebook's own H1, which wraps rather than truncates), the file, what
 * the notebook runs on, then the actions. The old single row gave the title
 * whatever the buttons left over and cut it with an ellipsis; in Spanish that
 * was two letters ("Fi…", "Si…").
 *
 * A notebook that runs in the browser also shows what the lab has saved for it
 * here: its exercises as squares, or, when the saved copy was made from an
 * earlier version of the notebook, a dashed outline and how to get the current
 * one. An older copy's results are not shown, since its exercises may differ.
 */
export function NotebookLink({
  filename,
  sectionDir,
  title,
  browserRunnable = false,
  exercises,
  minutes,
  status,
}: NotebookLinkProps) {
  const { t, locale } = useLocale();
  // The notebooks are written in English. A reader in another language is told
  // so on the card, before the click; an English reader sees no badge.
  const otherLanguage = locale !== NOTEBOOK_LANGUAGE;
  const githubHref = notebookLinkHref(sectionDir, filename, false);
  // Both the lab route and the label rule come from manifest.ts, which owns the
  // manifest-derived link helpers.
  const runHref = notebookHref(sectionDir, filename);
  const name = title || humanizeNotebook(filename).label;
  const saved = browserRunnable ? status : undefined;
  const older = saved?.copy === "older";

  return (
    <div
      data-saved-copy={saved?.copy}
      className={`flex flex-col gap-3 p-4 rounded-card glass ${
        // Caution is a dashed outline, as on a warn chip.
        older ? "border-dashed border-(--border-strong)" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="shrink-0 w-9 h-9 rounded-lg bg-(--surface-accent-subtle) flex items-center justify-center">
          <svg
            className="w-4.5 h-4.5 text-caption"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
        </div>

        <div className="min-w-0 flex-1">
          {/* The notebooks are written in English. Marking the title lets a
              Spanish screen reader pronounce it as English. */}
          <p className="text-sm font-medium text-(--ink) text-pretty break-words">
            <span lang={otherLanguage ? NOTEBOOK_LANGUAGE : undefined}>{name}</span>
            <NotebookLanguageBadge className="ml-2 align-middle" />
          </p>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
            <p className="max-w-full text-[11px] text-caption truncate font-mono">
              {filename}
            </p>
            {/* size="sm" as a PROP, not a trailing className: CopyButton
                selects its base classes from props (see copy-button.tsx). */}
            <CopyButton
              getText={() => `${sectionDir}/notebooks/${filename}`}
              label={t("lesson.copyNotebookPath")}
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* What it runs on, as text a reader can see. The reason a notebook
          cannot run here used to live only in a hover title on a grey button,
          which touch and screen-reader users never get.

          The sentence is reason-AGNOSTIC on purpose: of the notebooks that do
          not run in the browser, some need AWS and others only a package
          Pyodide cannot install (PennyLane, OpenFermion). Telling a chemistry
          learner they need paid quantum hardware is the misconception the free
          browser lab exists to remove, so it names what is true of all of
          them: they need the full Python setup. */}
      <p className="text-xs text-(--text-secondary)">
        {browserRunnable ? t("lesson.runsInBrowser") : t("lesson.runsLocally")}
      </p>
      {exercises !== undefined && minutes !== undefined && (
        <p data-notebook-size className="-mt-2 text-xs text-(--text-secondary) tabular-nums">
          {t("lesson.exerciseCount", { count: exercises }, exercises)}
          {" · "}
          {t("lesson.aboutMinutes", { count: minutes })}
        </p>
      )}

      {older && (
        <div className="flex flex-col gap-1 border-l border-dashed border-(--border-strong) pl-3">
          <p className="text-xs font-medium text-(--text-primary)">{t("lesson.olderCopy")}</p>
          <p className="text-xs text-(--text-secondary) text-pretty">{t("lesson.olderCopyReset")}</p>
          {/* Always the full lab, never the single-document app a phone gets
              from "Run in browser": only the lab has the file browser, and it
              opens on this notebook's folder. */}
          <a
            href={runHref}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start text-xs text-(--text-primary) underline underline-offset-2 interactive focus-ring"
            // Named for its notebook, like the card's other controls: a lesson
            // can show several older copies, and each link opens a different one.
            aria-label={t("lesson.olderCopyOpenLabAria", { label: name })}
          >
            {t("lesson.olderCopyOpenLab")}
          </a>
        </div>
      )}

      {saved && !older && saved.exercises > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-(--text-secondary)">
          <ExerciseMarks passed={saved.passed} />
          <span>
            {t("lesson.exercisesPassed", {
              passed: saved.passed.filter(Boolean).length,
              total: saved.exercises,
            })}
          </span>
        </p>
      )}

      <div className="flex items-center gap-2">
        {browserRunnable ? (
          <>
            <a
              href={runHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={openNotebookForViewport}
              {...labIntentHandlers}
              className="px-3 py-1.5 text-xs font-medium rounded-lg surface-accent interactive focus-ring"
              aria-label={t("lesson.runAria", { label: name })}
            >
              {t("lesson.runInBrowser")}
            </a>
            <a
              href={githubHref}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-lg text-caption hover:text-(--text-primary) hover:bg-(--surface-accent-subtle) interactive focus-ring"
              aria-label={t("lesson.viewOnGithub", { label: name })}
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                />
              </svg>
            </a>
          </>
        ) : (
          // The one thing to do with a notebook that does not run here is
          // read or download it, so that is the visible action. No grey
          // "Run in browser" stand-in: a control that does nothing is not a
          // reason.
          <a
            href={githubHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-(--bd) text-(--text-primary) hover:bg-(--surface-accent-subtle) interactive focus-ring"
            aria-label={t("lesson.openOnGithubAria", { label: name })}
          >
            {t("lesson.openOnGithub")}
          </a>
        )}
        {/* The file itself, as the lab serves it: for a learner who runs the
            notebook locally, and for an assistant fetching it to check work
            (scripts/check_notebook.py). A plain link, so it works with no
            JavaScript. */}
        <a
          href={notebookDownloadPath(sectionDir, filename)}
          download={filename}
          className="px-1 py-1.5 text-xs text-(--text-primary) underline underline-offset-2 interactive focus-ring rounded-xs"
          aria-label={t("lesson.downloadNotebookAria", { label: name })}
        >
          {t("lesson.downloadNotebook")}
        </a>
      </div>
    </div>
  );
}
