"use client";

import { Panel } from "./panel";
import type { RecordRow } from "@/lib/workspace";
import { useLocale } from "@/i18n";

/**
 * Z5 — RECORDS. The shortest solutions the learner has found ("Build a Bell pair …
 * 2 gates"), captured on every graded build-a-circuit Rep and surfaced nowhere else —
 * exactly the "artifact a peer would voluntarily show" the engagement law names. The
 * WHOLE panel is absent when no measurement exists. No pep talk.
 */
export function Records({ records }: { records: RecordRow[] }) {
  const { t } = useLocale();
  if (records.length === 0) return null;
  return (
    <Panel title={t("workspaceUi.recordsTitle")} id="ws-records" sub={t("workspaceUi.recordsSub")}>
      <ul className="flex flex-col text-sm">
        {records.map((r) => (
          <li
            key={r.id}
            className="flex items-center justify-between gap-3 border-t border-(--bd) py-2 first:border-t-0"
          >
            <span className="min-w-0 truncate text-(--text-body)">{r.title}</span>
            <span className="shrink-0 tabular-nums text-caption">
              {t("workspaceUi.gates", { count: r.gates }, r.gates)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
