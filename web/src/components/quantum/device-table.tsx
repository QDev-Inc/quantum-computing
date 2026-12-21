"use client";

import { useId, useState } from "react";
import { DEVICES, sortDevices, type Device, type SortKey } from "./devices";
import { costLabel } from "./cost";
import { fieldClass, LiveStatus, WidgetCard } from "./widget-ui";
import { useScrollRegion } from "@/hooks/use-scroll-region";
import { useLocale } from "@/i18n";

// Derived from the catalog, not hand-maintained: a device with a new technology
// family shows up under the filter automatically, and retiring the last device
// of a family retires its option instead of leaving one that yields an empty
// table. Set preserves DEVICES' insertion order, so the rendering is unchanged.
export const TECHNOLOGIES = ["All", ...new Set(DEVICES.map((d) => d.technology))];

export function DeviceTable() {
  const { t } = useLocale();
  const techId = useId();
  const [sortKey, setSortKey] = useState<SortKey>("model");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [tech, setTech] = useState<string>("All");
  const { regionProps } = useScrollRegion<HTMLDivElement>(t("widgets.devices.region"));

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const filtered = tech === "All" ? DEVICES : DEVICES.filter((d) => d.technology === tech);
  const sorted = sortDevices(filtered, sortKey, sortDir);
  const hasAnalog = sorted.some((d) => !d.gateModel);
  // Retired and offline devices are LISTED, not dropped. A learner who just read
  // the simulator ladder in 02-hardware comes here to look TN1 up; an absent row
  // reads as "I mis-remembered", a row marked Retired reads as "AWS retired it".
  const notLive = sorted.filter((d) => d.status !== "online").length;

  const sortProps = (key: SortKey, label: string) => ({
    sortBy: key,
    label,
    active: key === sortKey,
    dir: sortDir,
    onSort: handleSort,
  });

  return (
    <WidgetCard
      eyebrow={t("widgets.devices.eyebrow")}
      headerRight={
        <div className="flex items-center gap-2">
          <label htmlFor={techId} className="text-xs text-caption">
            {t("widgets.devices.technologyLabel")}
          </label>
          <select
            id={techId}
            aria-label={t("widgets.devices.technologyLabel")}
            value={tech}
            onChange={(e) => setTech(e.target.value)}
            className={`${fieldClass} px-2 py-1 text-xs`}
          >
            {TECHNOLOGIES.map((name) => (
              <option key={name} value={name}>
                {t(`widgets.devices.technology.${name}`)}
              </option>
            ))}
          </select>
        </div>
      }
    >
      <LiveStatus>
        {`${t("widgets.devices.shown", undefined, sorted.length)}${
          tech === "All" ? "" : `, ${t(`widgets.devices.technology.${tech}`)}`
        }${notLive ? t("widgets.devices.notLive", { n: notLive }) : ""}.`}
      </LiveStatus>

      {/* Table. Eight nowrap columns overflow a phone's content box, so the
          wrapper is a labelled keyboard scroll region when (and only when) it
          actually scrolls — the sort buttons inside it suppress the browser's
          implicit focusable-scroller fallback. */}
      <div {...regionProps}>
        <table className="w-full text-sm border-collapse">
          <caption className="sr-only">
            {t("widgets.devices.caption")}
          </caption>
          <thead>
            <tr className="border-b border-(--bd) bg-(--field)">
              <SortableTh {...sortProps("model", t("widgets.devices.model"))} />
              <th scope="col" className="px-4 py-2 text-left font-medium text-caption whitespace-nowrap">
                {t("widgets.devices.statusLabel")}
              </th>
              <SortableTh {...sortProps("technology", t("widgets.devices.technologyLabel"))} />
              <th scope="col" className="px-4 py-2 text-left font-medium text-caption whitespace-nowrap">
                {t("widgets.devices.vendor")}
              </th>
              <SortableTh {...sortProps("qubits", t("widgets.devices.qubits"))} />
              <th scope="col" className="px-4 py-2 text-left font-medium text-caption whitespace-nowrap">
                {t("widgets.devices.connectivityLabel")}
              </th>
              <th scope="col" className="px-4 py-2 text-left font-medium text-caption whitespace-nowrap">
                {t("widgets.devices.gateModel")}
              </th>
              <th scope="col" className="px-4 py-2 text-left font-medium text-caption whitespace-nowrap">
                {t("widgets.devices.cost")}
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((device) => {
              const isAnalog = !device.gateModel;
              return (
                <tr
                  key={device.model}
                  className={[
                    "border-b border-(--bd) last:border-0 transition-colors",
                    isAnalog
                      ? "bg-warm/10"
                      : "hover:bg-(--surface-accent-subtle)",
                  ].join(" ")}
                >
                  <td className="px-4 py-2.5 font-mono font-medium text-(--ink) whitespace-nowrap">
                    {device.model}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <StatusBadge device={device} />
                  </td>
                  <td className="px-4 py-2.5 text-caption whitespace-nowrap">
                    {t(`widgets.devices.technology.${device.technology}`)}
                  </td>
                  <td className="px-4 py-2.5 text-caption whitespace-nowrap">
                    {device.vendor}
                  </td>
                  <td className="px-4 py-2.5 text-caption tabular-nums">
                    {device.qubits}
                  </td>
                  <td className="px-4 py-2.5 text-caption whitespace-nowrap">
                    {t(`widgets.devices.connectivity.${device.connectivity}`)}
                  </td>
                  <td className="px-4 py-2.5 text-caption">
                    {t(device.gateModel ? "widgets.devices.yes" : "widgets.devices.no")}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-caption whitespace-nowrap">
                    {costLabel(device.provider, t)}
                    {device.note ? ` (${t(`widgets.devices.notes.${device.note}`)})` : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hasAnalog && (
        <div className="flex items-center gap-1.5 border-t border-(--bd) px-4 py-2">
          <span
            className="inline-block h-3 w-3 rounded bg-warm/10 ring-1 ring-warm/40"
            aria-hidden="true"
          />
          <span className="text-[11px] text-caption">
            {t("widgets.devices.analogLegend")}
          </span>
        </div>
      )}
    </WidgetCard>
  );
}

/**
 * Lifecycle badge. Carries its meaning in TEXT, never in colour alone — the
 * whole point of listing a retired device instead of deleting it is that the
 * learner can read why it is here, and a colour-only cue would be invisible to
 * a screen reader and ambiguous to everyone else.
 */
function StatusBadge({ device }: { device: Device }) {
  const { t } = useLocale();
  const tone =
    device.status === "online"
      ? "bg-accent-light/15 text-accent-dark ring-accent-dark/25"
      : device.status === "offline"
        ? "bg-warm/15 text-(--ink) ring-warm/40"
        : "bg-(--field) text-caption ring-(--bd)";
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 whitespace-nowrap ${tone}`}
      title={t(`widgets.devices.statusTitle.${device.status}`)}
    >
      {t(`widgets.devices.status.${device.status}`)}
    </span>
  );
}

/**
 * One sortable header cell. Single-sources the aria-sort wiring and the
 * touch-target/focus class recipe that the Model/Technology/Qubits headers
 * previously maintained in three byte-identical copies. Declared at module
 * scope (not inside DeviceTable) so its element type is stable across renders —
 * a per-render component would remount the header on every sort click and drop
 * keyboard focus off the button the user just activated.
 */
function SortableTh({
  sortBy,
  label,
  active,
  dir,
  onSort,
}: {
  sortBy: SortKey;
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  onSort: (key: SortKey) => void;
}) {
  const { t } = useLocale();
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className="px-4 py-2 text-left font-medium text-caption whitespace-nowrap"
    >
      <button
        onClick={() => onSort(sortBy)}
        aria-label={t("widgets.devices.sortBy", { label: label.toLowerCase() })}
        className="flex items-center gap-1 -mx-2 -my-1 px-2 py-1 rounded hover:text-(--ink) transition-colors interactive focus-ring"
      >
        {label}
        <SortIndicator active={active} dir={dir} />
      </button>
    </th>
  );
}

function SortIndicator({ active, dir }: { active: boolean; dir: "asc" | "desc" }) {
  if (!active) {
    return (
      <span className="opacity-30 text-[10px] select-none" aria-hidden="true">
        ↕
      </span>
    );
  }
  return (
    <span className="text-accent-dark text-[10px] select-none" aria-hidden="true">
      {dir === "asc" ? "↑" : "↓"}
    </span>
  );
}
