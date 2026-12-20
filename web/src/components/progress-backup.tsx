"use client";

import { useRef, useState } from "react";
import { useLocale } from "@/i18n";
import { isSyncConfigured } from "@/lib/live-features";
import {
  MAX_BACKUP_BYTES,
  backupFileName,
  backupHasProgress,
  backupIsEmpty,
  buildBackup,
  parseBackup,
  restoreBackup,
} from "@/lib/progress-backup";

/**
 * "Download my progress" and "Restore from file".
 *
 * Progress lives in this browser's storage and nowhere else, so this is the
 * learner's own copy of it. The file is plain JSON. Restoring merges it with
 * what is here through the sync merge rules (see progress-backup), so it can
 * be done twice, or on a browser that already has progress, without loss.
 *
 * The outcome is said in words and by form: a solid rule for a restore that
 * went through, a dashed one for a file that was refused or held nothing
 * this site could use.
 */

type Outcome =
  | { tone: "done"; label: string; detail: string }
  | { tone: "refused"; label: string; detail: string };

export function ProgressBackup() {
  const { t } = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const download = () => {
    const file = buildBackup();
    if (backupIsEmpty(file)) {
      setOutcome({ tone: "refused", label: t("runbookUi.backupNothingLabel"), detail: t("runbookUi.backupNothingToSave") });
      return;
    }
    const name = backupFileName();
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setOutcome({ tone: "done", label: t("runbookUi.backupSavedLabel"), detail: name });
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    const refused = (detail: string) =>
      setOutcome({ tone: "refused", label: t("runbookUi.backupRefusedLabel"), detail });
    if (file.size > MAX_BACKUP_BYTES) return refused(t("runbookUi.backupTooLarge"));
    let text: string;
    try {
      text = await file.text();
    } catch {
      return refused(t("runbookUi.backupUnreadable"));
    }
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      return refused(t(parsed.reason === "too-large" ? "runbookUi.backupTooLarge" : "runbookUi.backupInvalid"));
    }
    const skipped = parsed.skipped > 0 ? t("runbookUi.backupSkipped", { count: parsed.skipped }, parsed.skipped) : "";
    const sentences = (first: string) => [first, skipped].filter(Boolean).join(" ");
    // Nothing usable in it: said as a refusal, never as "already here".
    if (!backupHasProgress(parsed)) return refused(sentences(t("runbookUi.backupEmptyFile")));
    const changed = restoreBackup(parsed);
    setOutcome({
      tone: "done",
      label: t("runbookUi.backupRestoredLabel"),
      detail: sentences(
        changed > 0 ? t("runbookUi.backupRestored", { count: changed }, changed) : t("runbookUi.backupNothingNew"),
      ),
    });
  };

  const button =
    "inline-flex items-center rounded-control border border-(--bd) px-4 py-2 text-sm font-medium text-(--text-primary) hover:bg-(--surface-accent-subtle) interactive focus-ring";

  return (
    <section aria-labelledby="progress-backup-heading" className="mt-4 rounded-card glass px-5 py-6 sm:px-6">
      <h2 id="progress-backup-heading" className="eyebrow eyebrow-mut">
        {t("runbookUi.backupHeading")}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-(--text-secondary)">
        {/* Only true while there is no account to sync to. */}
        {!isSyncConfigured() && `${t("runbookUi.backupLocalOnly")} `}
        {t("runbookUi.backupBody")}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className={button} onClick={download}>
          {t("runbookUi.backupDownload")}
        </button>
        <button type="button" className={button} onClick={() => input.current?.click()}>
          {t("runbookUi.backupRestore")}
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-backup-file
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Cleared so choosing the same file again fires a change.
            e.target.value = "";
            void restore(file);
          }}
        />
      </div>
      <p className="mt-3 max-w-2xl text-xs leading-relaxed text-caption">{t("runbookUi.backupRestoreNote")}</p>
      <div role="status" aria-live="polite">
        {outcome && (
          <p
            data-backup-outcome={outcome.tone}
            className={`mt-4 border-l-2 pl-3 text-sm leading-relaxed text-(--text-primary) ${
              outcome.tone === "done" ? "border-solid border-(--text-primary)" : "border-dashed border-(--text-primary)"
            }`}
          >
            <span className="font-medium">{outcome.label}.</span> {outcome.detail}
          </p>
        )}
      </div>
    </section>
  );
}
