"use client";

import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/workspace/panel";
import { LabeledSlider } from "@/components/quantum/widget-ui";
import { formatRadians } from "@/components/quantum/format";
import { MAX_QUBITS, type Program } from "@/components/quantum/qsim-dsl";
import { CircuitDiagram } from "@/components/quantum/circuit-diagram";
import { MAX_SHARE_SRC } from "@/lib/circuit-url";
import { benchButtonClass, benchGroupLabelClass } from "./controls";
import { PALETTE } from "./palette";
import { useLocale } from "@/i18n";

/**
 * The editor half of the bench: a plain styled textarea over the qsim DSL (the
 * QPU panel's own precedent — Monaco buys nothing for a 15-line language), a
 * gate palette that inserts template instructions at the caret, presets that
 * replace the whole source, and the parse status line. The status line is the
 * ONLY place a parse error appears; the right-hand panels keep rendering the
 * last-good program (the Quirk principle — never blank the readouts).
 */

// The palette lives in ./palette (pure data, importable from the server-side
// welcome page); re-exported here for existing consumers of this module.
export { PALETTE } from "./palette";

export const PRESETS: { name: string; src: string }[] = [
  { name: "Superposition", src: "H 0" },
  { name: "Bell pair", src: "# Bell pair\nH 0\nCNOT 0 1" },
  { name: "GHZ-3", src: "# GHZ across three qubits\nH 0\nCNOT 0 1\nCNOT 1 2" },
  { name: "GHZ-4", src: "# GHZ across four qubits\nH 0\nCNOT 0 1\nCNOT 1 2\nCNOT 2 3" },
  { name: "Interference", src: "H 0\nZ 0\nH 0" },
  { name: "Ramsey", src: "H 0\nRZ 0 theta\nH 0" },
];

export function ComposePanel({
  source,
  onSourceChange,
  program,
  parsed,
  showTheta,
  theta,
  onThetaChange,
  shareHash,
  onPreset,
}: {
  source: string;
  onSourceChange: (src: string) => void;
  /** A preset REPLACES the circuit — the bench uses this to end "editing" mode. */
  onPreset?: () => void;
  /** The LAST-GOOD program — the diagram renders from this, never from a broken parse (the Quirk principle). */
  program: Program;
  /** The CURRENT parse (may carry an error) — drives the status line. */
  parsed: Program;
  /** From the LAST-GOOD program, so mid-edit errors don't flash the slider away. */
  showTheta: boolean;
  theta: number;
  onThetaChange: (v: number) => void;
  /** Canonical share fragment for the current source, or null while it doesn't parse. */
  shareHash: string | null;
}) {
  const { t } = useLocale();
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  // Last-known caret, tracked on the textarea's own events. A palette click
  // moves focus to the button before the handler runs, so reading selectionStart
  // at click time would always see a blurred textarea — the ref remembers where
  // the learner actually was. null = untouched -> append at the end.
  const caretRef = useRef<number | null>(null);
  const [copied, setCopied] = useState(false);
  // The link the last "Copy share link" produced, and whether the clipboard
  // took it. Shown as selectable text in a status, so the copy is announced
  // and an agent (or a browser with no clipboard access) can read the link
  // without the clipboard. It names the circuit it was made for, and shows
  // only while that is still the circuit: an edit makes the link stale.
  const [sharedFor, setShared] = useState<{ url: string; ok: boolean; source: string } | null>(null);
  const shared = sharedFor && sharedFor.source === source ? sharedFor : null;
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  const rememberCaret = () => {
    const ta = taRef.current;
    if (ta) caretRef.current = ta.selectionEnd;
  };

  const insertInstruction = (template: string) => {
    const pos = Math.min(caretRef.current ?? source.length, source.length);
    const before = source.slice(0, pos);
    const after = source.slice(pos);
    // The instruction always lands on its own line, wherever the caret sits.
    const prefix = before.length === 0 || before.endsWith("\n") ? "" : "\n";
    const suffix = after.length === 0 || after.startsWith("\n") ? "" : "\n";
    onSourceChange(before + prefix + template + suffix + after);
    const caret = pos + prefix.length + template.length;
    caretRef.current = caret;
    // Hand focus back after React commits the new value.
    requestAnimationFrame(() => {
      const ta = taRef.current;
      if (!ta) return;
      ta.focus();
      try {
        ta.setSelectionRange(caret, caret);
      } catch {
        /* selection unavailable */
      }
    });
  };

  const applyPreset = (src: string) => {
    caretRef.current = null; // the old caret means nothing in the new circuit
    onSourceChange(src);
    // Swapping in a preset is a "start fresh" gesture: without this, Save would
    // still OVERWRITE the previously loaded circuit under its old name.
    onPreset?.();
  };

  const copyShareLink = async () => {
    try {
      // Flush the canonical fragment first so the copied URL never lags the
      // 300ms debounce behind the latest keystroke.
      if (shareHash !== null) window.history.replaceState(null, "", `#${shareHash}`);
    } catch {
      /* history unavailable: the address bar keeps what it has */
    }
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setShared({ url, ok: true, source });
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable: the link is shown below, and the address bar holds it.
      setShared({ url, ok: false, source });
    }
  };

  const gateCount = parsed.gates.length;
  const statusText = `${t("widgets.common.qubits", undefined, parsed.n)} — ${t(
    "widgets.playground.gates",
    undefined,
    gateCount,
  )}`;

  return (
    <Panel
      title={t("playgroundUi.compose")}
      id="compose"
      headingRight={
        <button
          type="button"
          onClick={() => void copyShareLink()}
          className="rounded px-1.5 py-0.5 text-xs font-medium text-accent-dark hover:underline interactive focus-ring"
        >
          {copied ? t("common.copied") : t("playgroundUi.copyShare")}
        </button>
      }
    >
      <textarea
        ref={taRef}
        value={source}
        onChange={(e) => {
          caretRef.current = e.target.selectionEnd;
          onSourceChange(e.target.value);
        }}
        onSelect={rememberCaret}
        onBlur={rememberCaret}
        aria-label={t("widgets.playground.sourceAria")}
        spellCheck={false}
        rows={Math.max(10, source.split("\n").length + 1)}
        maxLength={MAX_SHARE_SRC}
        className="w-full resize-y rounded-control border border-(--bd) bg-(--field) px-3 py-2.5 font-mono text-sm text-(--ink) focus-ring"
      />

      <p role="status" className="mt-2 min-h-4 text-xs">
        {parsed.error ? (
          <span className="font-mono text-danger-dark">
            {parsed.errorLine !== undefined
              ? t("widgets.dsl.atLine", { line: parsed.errorLine, message: parsed.error })
              : parsed.error}
          </span>
        ) : (
          <span className="tabular-nums text-caption">{statusText}</span>
        )}
      </p>

      <p role="status" className="mt-1 text-xs text-caption" data-testid="share-link-status">
        {shared && (
          <>
            {t(shared.ok ? "playgroundUi.linkCopied" : "playgroundUi.linkNotCopied")}{" "}
            <span className="select-all break-all font-mono text-(--text-primary)">{shared.url}</span>
          </>
        )}
      </p>

      <CircuitDiagram program={program} stale={Boolean(parsed.error)} />

      <div className="mt-4 space-y-2">
        {PALETTE.map((row) => (
          <div key={row.group} className="flex flex-wrap items-center gap-1.5">
            <span className={benchGroupLabelClass}>{t(`widgets.playground.groups.${row.group}`)}</span>
            {row.chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => insertInstruction(chip.template)}
                aria-label={t("widgets.playground.insert", { template: chip.template })}
                className="rounded-chip border border-(--bd) bg-(--field) px-2 py-1 font-mono text-[11px] text-(--mut) hover:text-(--ink) interactive focus-ring"
              >
                {chip.label}
              </button>
            ))}
            {row.hint && (
              <span className="text-[10px] text-caption">{t("widgets.playground.thetaHint")}</span>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <span className={benchGroupLabelClass}>{t("widgets.playground.presetsLabel")}</span>
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => applyPreset(p.src)}
            className={benchButtonClass}
          >
            {t(`widgets.playground.presets.${p.name}`)}
          </button>
        ))}
      </div>

      <p className="mt-3 text-xs text-caption">
        {t("widgets.playground.syntaxNote", { max: MAX_QUBITS })}
      </p>

      {showTheta && (
        <LabeledSlider
          label={<>&#952;</>}
          value={theta}
          min={0}
          max={2 * Math.PI}
          step={Math.PI / 60}
          onChange={onThetaChange}
          ariaLabel={t("widgets.common.rotationAria")}
          ariaValueText={t("widgets.common.radians", { value: theta.toFixed(2) })}
          display={formatRadians(theta)}
          rowClassName="mt-4 flex items-center gap-3"
          labelClassName="font-mono text-sm text-(--mut)"
        />
      )}
    </Panel>
  );
}
