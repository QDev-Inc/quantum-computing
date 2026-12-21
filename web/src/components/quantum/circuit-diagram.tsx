"use client";

import { memo } from "react";
import { ROT, type Program } from "./qsim-dsl";
import { gateLabel } from "./widget-ui";
import { layoutCircuit, type GateFamily } from "./circuit-layout";
import { useLocale, type TFunction } from "@/i18n";

/**
 * A read-only, live-updating SVG rendering of the LAST-GOOD program under the
 * playground editor (the Quirk principle — a broken keystroke never blanks it;
 * the bench passes `stale` instead). Presentational and memo'd: it holds no
 * state and re-renders only when `program` or `stale` change.
 *
 * Every circuit here is measured on all qubits at submit, so a measure stage is
 * ALWAYS appended and the classical register is drawn — the diagram teaches the
 * full "prepare |0>, apply gates, measure" arc, not just the unitary.
 */

// Geometry (px). Wire i sits at TOP + i*PITCH_Y; the classical rail one pitch
// below the last wire.
const GUTTER = 52; // wire-label column (q{i} + initial ket)
const TOP = 26;
const PITCH_Y = 48;
const BOX = 32; // single-qubit / measure box (square)
const BOX_RX = 2;
const W_ROT = 52; // wider box for the two-line RX/RY/RZ label
const COL_GAP = 20; // added to the widest box in a column
const RIGHT_PAD = 12; // between the measure column and the SVG right edge
const BOTTOM_PAD = 22; // below the classical rail

// The Quantum Design System's circuit: wires in --wire, gate boxes on the
// canvas inside a --border-strong outline with 2px corners, mono labels, and
// control dots and target rings in ink. Every gate family is drawn the same
// way; the label, not a hue, says which gate it is.
const GATE_BOX = "fill-(--bg-canvas) stroke-(--border-strong) stroke-[1]";
const GATE_TEXT = "fill-(--text-primary)";
const FAMILY_STYLE: Record<GateFamily, { box: string; text: string }> = {
  h: { box: GATE_BOX, text: GATE_TEXT },
  x: { box: GATE_BOX, text: GATE_TEXT },
  rot: { box: GATE_BOX, text: GATE_TEXT },
  phase: { box: GATE_BOX, text: GATE_TEXT },
};
const WIRE = "stroke-(--wire) stroke-[1]";
const INK_STROKE = "stroke-(--text-primary)";
const INK_FILL = "fill-(--text-primary)";
const LABEL = "fill-(--text-secondary) font-mono";
const MEASURE_BOX = GATE_BOX;

const isRot = (name: string) => ROT.has(name);
const boxWidthFor = (name: string) => (isRot(name) ? W_ROT : BOX);

/** The angle glyph inside a rotation box — mirrors gateLabel() so chips and the
 * diagram never drift: a slider-bound angle shows θ, a literal its 2-dp value. */
function angleText(theta: number | undefined, bound: boolean | undefined): string {
  return bound ? "θ" : (theta ?? 0).toFixed(2);
}

function ariaSentence(program: Program, n: number, depth: number, t: TFunction): string {
  if (program.gates.length === 0) {
    return t("widgets.circuit.ariaEmpty", undefined, n);
  }
  const list = program.gates.map((g) => gateLabel(g)).join("; ");
  return t("widgets.circuit.aria", { depth, list }, n);
}

export const CircuitDiagram = memo(function CircuitDiagram({
  program,
  stale = false,
}: {
  program: Program;
  stale?: boolean;
}) {
  const { t } = useLocale();
  const layout = layoutCircuit(program);
  const { n, cols, depth, gates } = layout;

  // Column widths: widest box in the column + a fixed gap. Cumulative left
  // edges from the gutter; every gate is centered in its column slot. Geometry
  // runs on `cols` (visual columns); only the aria sentence speaks of `depth`.
  const colWidths = new Array<number>(cols).fill(0);
  for (const p of gates) {
    colWidths[p.col] = Math.max(colWidths[p.col], boxWidthFor(p.g.gate));
  }
  for (let c = 0; c < cols; c++) colWidths[c] += COL_GAP;

  const colCenterX = new Array<number>(cols).fill(0);
  let cursor = GUTTER;
  for (let c = 0; c < cols; c++) {
    colCenterX[c] = cursor + colWidths[c] / 2;
    cursor += colWidths[c];
  }
  const measureWidth = BOX + COL_GAP;
  const measureCenterX = cursor + measureWidth / 2;

  const wireY = (i: number) => TOP + i * PITCH_Y;
  const yRail = TOP + n * PITCH_Y;
  const W = cursor + measureWidth + RIGHT_PAD;
  const H = yRail + BOTTOM_PAD;
  const wireX2 = W - 8;

  const wires = Array.from({ length: n }, (_, i) => i);
  // While the source does not parse, the diagram still shows the last circuit
  // that did. Its name says so, and its outline is dashed: caution by form.
  const described = ariaSentence(program, n, depth, t);
  const sentence = stale ? t("widgets.circuit.lastValid", { sentence: described }) : described;

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={t("widgets.circuit.region")}
      data-stale={stale || undefined}
      className={`mt-3 overflow-x-auto rounded-sm border border-(--bd) bg-(--bg-canvas) px-2 py-1 focus-ring ${
        stale ? "border-dashed opacity-50" : ""
      } transition-opacity motion-reduce:transition-none`}
    >
      <svg role="img" aria-label={sentence} width={W} height={H} className="block">
        {/* Layer 1: wires + gutter labels */}
        {wires.map((i) => (
          <line
            key={`wire-${i}`}
            x1={GUTTER}
            y1={wireY(i)}
            x2={wireX2}
            y2={wireY(i)}
            className={WIRE}
          />
        ))}
        {wires.map((i) => (
          <g key={`label-${i}`} aria-hidden="true">
            <text
              x={5}
              y={wireY(i)}
              dominantBaseline="central"
              className={`${LABEL} text-[10px]`}
            >
              q{i}
            </text>
            <text
              x={24}
              y={wireY(i)}
              dominantBaseline="central"
              className={`${LABEL} text-[9px]`}
            >
              |0&#10217;
            </text>
          </g>
        ))}

        {/* Classical rail: a doubled line one pitch below the last wire, with
            the bundled-register slash + bit count. */}
        <line
          x1={GUTTER}
          y1={yRail - 1.5}
          x2={wireX2}
          y2={yRail - 1.5}
          className={WIRE}
        />
        <line
          x1={GUTTER}
          y1={yRail + 1.5}
          x2={wireX2}
          y2={yRail + 1.5}
          className={WIRE}
        />
        <line
          x1={GUTTER + 4}
          y1={yRail + 4}
          x2={GUTTER + 12}
          y2={yRail - 4}
          className={WIRE}
          aria-hidden="true"
        />
        <text
          x={5}
          y={yRail}
          dominantBaseline="central"
          aria-hidden="true"
          className={`${LABEL} text-[10px]`}
        >
          c
        </text>
        <text
          x={GUTTER + 15}
          y={yRail - 5}
          aria-hidden="true"
          className={`${LABEL} text-[9px]`}
        >
          {n}
        </text>

        {/* Layer 2: connectors — CNOT verticals + meter drops to the rail. */}
        {gates
          .filter((p) => p.g.gate === "CNOT")
          .map((p, i) => (
            <line
              key={`conn-${i}`}
              x1={colCenterX[p.col]}
              y1={wireY(p.g.control ?? 0)}
              x2={colCenterX[p.col]}
              y2={wireY(p.g.target)}
              className={`${INK_STROKE} stroke-[1]`}
            />
          ))}
        {wires.map((i) => {
          const top = wireY(i) + BOX / 2;
          const base = yRail - 6;
          return (
            <g key={`drop-${i}`} aria-hidden="true">
              <line
                x1={measureCenterX - 1.5}
                y1={top}
                x2={measureCenterX - 1.5}
                y2={base}
                className={WIRE}
              />
              <line
                x1={measureCenterX + 1.5}
                y1={top}
                x2={measureCenterX + 1.5}
                y2={base}
                className={WIRE}
              />
              <polygon
                points={`${measureCenterX - 4},${base} ${measureCenterX + 4},${base} ${measureCenterX},${yRail}`}
                className="fill-(--wire)"
              />
            </g>
          );
        })}

        {/* Layer 3: boxes and disks. */}
        {gates.map((p, i) => {
          if (p.g.gate === "CNOT") {
            return (
              <g key={`disk-${i}`}>
                <circle
                  cx={colCenterX[p.col]}
                  cy={wireY(p.g.control ?? 0)}
                  r={3.5}
                  className={INK_FILL}
                />
                <circle
                  cx={colCenterX[p.col]}
                  cy={wireY(p.g.target)}
                  r={9}
                  className={`fill-(--bg-canvas) ${INK_STROKE} stroke-[1]`}
                />
              </g>
            );
          }
          const w = boxWidthFor(p.g.gate);
          return (
            <rect
              key={`box-${i}`}
              x={colCenterX[p.col] - w / 2}
              y={wireY(p.g.target) - BOX / 2}
              width={w}
              height={BOX}
              rx={BOX_RX}
              className={FAMILY_STYLE[p.family].box}
            />
          );
        })}
        {wires.map((i) => (
          <rect
            key={`meter-box-${i}`}
            data-testid="meter"
            x={measureCenterX - BOX / 2}
            y={wireY(i) - BOX / 2}
            width={BOX}
            height={BOX}
            rx={BOX_RX}
            className={MEASURE_BOX}
          />
        ))}

        {/* Layer 4: glyphs — gate labels, CNOT plus, meter dials. */}
        {gates.map((p, i) => {
          const cx = colCenterX[p.col];
          if (p.g.gate === "CNOT") {
            const cy = wireY(p.g.target);
            return (
              <g key={`plus-${i}`} aria-hidden="true" className={`${INK_STROKE} stroke-[1]`}>
                <line x1={cx - 9} y1={cy} x2={cx + 9} y2={cy} />
                <line x1={cx} y1={cy - 9} x2={cx} y2={cy + 9} />
              </g>
            );
          }
          const cy = wireY(p.g.target);
          if (isRot(p.g.gate)) {
            return (
              <g key={`glyph-${i}`} aria-hidden="true" textAnchor="middle" className={FAMILY_STYLE[p.family].text}>
                <text x={cx} y={cy - 6} className="font-mono text-[11px]">
                  {p.g.gate}
                </text>
                <text x={cx} y={cy + 8} className="font-mono text-[9px]">
                  {angleText(p.g.theta, p.g.bound)}
                </text>
              </g>
            );
          }
          return (
            <text
              key={`glyph-${i}`}
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              aria-hidden="true"
              className={`${FAMILY_STYLE[p.family].text} font-mono text-[12px]`}
            >
              {p.g.gate}
            </text>
          );
        })}
        {wires.map((i) => (
          // Local coords translated to the meter box center: a 180-degree dial
          // arc plus a needle, the standard measurement glyph.
          <g
            key={`meter-glyph-${i}`}
            aria-hidden="true"
            transform={`translate(${measureCenterX} ${wireY(i)})`}
            className={`${INK_STROKE} fill-none stroke-[1]`}
          >
            <path d="M -9,5 A 9,7 0 0 1 9,5" />
            <line x1={0} y1={5} x2={7} y2={-5} />
          </g>
        ))}
      </svg>
    </div>
  );
});
