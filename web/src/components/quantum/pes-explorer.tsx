"use client";

import { useMemo, useState } from "react";
import { Chip, ErrorCard, LabeledSlider, WidgetCard } from "./widget-ui";
import { extent, linearScale, linePath, plotInner, type Plot } from "./chart-utils";
import { H2, R_MAX, R_MIN, R_PITCH } from "./h2-data";
import { h2Energies, oneQubitGroundEnergy } from "./chemistry";
import { parseJsonObject, readNumberInRange } from "./parse-utils";
import { formatFixed, formatHartree, formatAngstrom, hartreeSR, angstromSR } from "./format";
import { rich, useLocale } from "@/i18n";

/**
 * Inline potential-energy-surface explorer rendered from a ```qpes fenced block.
 * Reads the committed STO-3G H2 dissociation fixture (h2-data.ts) and plots two
 * curves versus bond length R: the STO-3G full-CI (FCI) dissociation curve and
 * the restricted Hartree-Fock (HF) curve. Sparse VQE dots are overlaid at
 * (R, c0 - hypot(cz, cx)) — the analytic ground energy of the tapered
 * single-qubit Hamiltonian c0 I + cz Z + cx X — to show they land on the FCI
 * curve. A draggable scrubber reads out FCI, HF, and the HF-FCI gap (static
 * correlation energy) at the chosen R, and a callout explains why restricted HF
 * fails to dissociate. Fence body (optional) `{ "mark": 0.75 }` sets the initial
 * scrubber; empty marks the equilibrium bond length. Pure client, no SSR/AWS.
 */

const PLOT: Plot = { w: 320, h: 200, padL: 40, padR: 12, padT: 12, padB: 28 };
const { innerW, innerH } = plotInner(PLOT);
const VQE_STRIDE = 6; // overlay a VQE dot every Nth fixture point

// ---------------------------------------------------------------------------
// Parsing + validation
// ---------------------------------------------------------------------------

type ParseResult = { ok: true; mark: number } | { ok: false; error: string };

function parseSource(source: string): ParseResult {
  const base = parseJsonObject(source);
  if (!base.ok) return base;
  if (base.obj === null) return { ok: true, mark: H2.equilibrium.R };
  const m = readNumberInRange(
    base.obj,
    "mark",
    H2.equilibrium.R,
    R_MIN,
    R_MAX,
    "angstrom"
  );
  if (!m.ok) return m;
  return { ok: true, mark: m.value };
}

/** Snap onto the fixture's sampling grid — the lattice the scrubber steps on. */
function snapR(R: number): number {
  const n = Math.round((R - R_MIN) / R_PITCH);
  return Math.min(R_MAX, Math.max(R_MIN, R_MIN + n * R_PITCH));
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function PesExplorer({ source }: { source: string }) {
  const { t } = useLocale();
  const parsed = useMemo(() => parseSource(source), [source]);

  // Geometry of the curves + axis bounds — keyed on the (static) fixture.
  const geom = useMemo(() => {
    const points = H2.points;
    const rMin = R_MIN;
    const rMax = R_MAX;

    const energies = points.flatMap((p) => [p.fci, p.hf]);
    const { min: eMin, max: eMax } = extent(energies);
    const ePad = (eMax - eMin) * 0.06;
    const yLo = eMin - ePad;
    const yHi = eMax + ePad;

    const sx = linearScale(rMin, rMax, PLOT.padL, PLOT.padL + innerW);
    const sy = linearScale(yHi, yLo, PLOT.padT, PLOT.padT + innerH);

    const toPath = (vals: number[]) =>
      linePath(points.map((p, i) => ({ x: sx(p.R), y: sy(vals[i]) })));

    const fciPath = toPath(points.map((p) => p.fci));
    const hfPath = toPath(points.map((p) => p.hf));

    const vqeDots = points
      .filter((_, i) => i % VQE_STRIDE === 0)
      .map((p) => ({ R: p.R, x: sx(p.R), y: sy(oneQubitGroundEnergy(p.c0, p.cz, p.cx)) }));

    // Minimum-FCI marker. loadH2Curve pins `equilibrium` to the argmin of
    // `points`, so this coordinate pair is guaranteed to sit ON the FCI path.
    const eqR = H2.equilibrium.R;
    const eqFci = H2.equilibrium.fci;
    // The FCI energy at the RIGHT EDGE of the sampled domain — deliberately not
    // called the dissociation asymptote. H2 is not dissociated at R = 2.70 A:
    // the curve is still climbing 0.28 mHa over the final 0.05 A step, and it
    // sits 1.42 mHa BELOW its own STO-3G limit 2*E(H, STO-3G) = -0.933164 Ha
    // (computed from the STO-3G hydrogen contraction). So `rightDepth` is a
    // lower bound on the well depth, not the well depth.
    const rightFci = points[points.length - 1].fci;
    const rightDepth = rightFci - eqFci;

    return {
      points,
      rMin,
      rMax,
      yLo,
      yHi,
      sx,
      sy,
      fciPath,
      hfPath,
      vqeDots,
      eqR,
      eqFci,
      rightFci,
      rightDepth,
    };
  }, []);

  // Seeded onto the scrubber's own lattice so the thumb, the readout and the
  // aria-valuetext cannot disagree from first paint.
  const [mark, setMark] = useState(() =>
    snapR(parsed.ok ? parsed.mark : H2.equilibrium.R)
  );

  // Read FCI/HF/gap at the current scrubber position.
  const readout = useMemo(() => {
    const { fci, hf } = h2Energies(mark, geom.points);
    return { fci, hf, gap: hf - fci };
  }, [mark, geom.points]);

  // The parse/error early-return happens only AFTER all hooks are declared.
  if (!parsed.ok) {
    return <ErrorCard label="qpes" message={parsed.error} />;
  }

  const { sx, sy, rMin, rMax, yLo, yHi } = geom;
  const markX = sx(mark);
  const markFciY = sy(readout.fci);
  const markHfY = sy(readout.hf);

  const plotAria = t("widgets.pes.plotAria", {
    rMin: angstromSR(rMin, 2, t),
    rMax: angstromSR(rMax, 2, t),
    yHi: hartreeSR(yHi, 2, t),
    yLo: hartreeSR(yLo, 2, t),
    eq: angstromSR(geom.eqR, 2, t),
    mark: angstromSR(mark, 2, t),
    fci: hartreeSR(readout.fci, 3, t),
    hf: hartreeSR(readout.hf, 3, t),
    gap: hartreeSR(readout.gap, 3, t),
  });

  return (
    <WidgetCard
      eyebrow={t("widgets.pes.eyebrow")}
      chips={
        <>
          <Chip>{t("widgets.pes.chip")}</Chip>
          <Chip tone="warn">{t("widgets.ham.basisChip")}</Chip>
        </>
      }
    >
      <div className="flex flex-col gap-6 px-4 py-4 sm:flex-row">
        {/* Plot */}
        <div className="min-w-0 flex-1">
          <svg
            viewBox={`0 0 ${PLOT.w} ${PLOT.h}`}
            width={PLOT.w}
            height={PLOT.h}
            role="img"
            aria-label={plotAria}
            className="w-full max-w-[360px] mx-auto block"
          >
            {/* axes */}
            <line
              x1={PLOT.padL}
              y1={PLOT.padT}
              x2={PLOT.padL}
              y2={PLOT.h - PLOT.padB}
              stroke="currentColor"
              strokeWidth={1}
              className="text-(--text-disabled)"
            />
            <line
              x1={PLOT.padL}
              y1={PLOT.h - PLOT.padB}
              x2={PLOT.w - PLOT.padR}
              y2={PLOT.h - PLOT.padB}
              stroke="currentColor"
              strokeWidth={1}
              className="text-(--text-disabled)"
            />

            {/* right-edge FCI reference (NOT the true dissociation asymptote —
                see the honesty note below) */}
            <line
              x1={PLOT.padL}
              y1={sy(geom.rightFci)}
              x2={PLOT.w - PLOT.padR}
              y2={sy(geom.rightFci)}
              stroke="currentColor"
              strokeWidth={0.8}
              strokeDasharray="3 3"
              className="text-(--text-tertiary)"
            />

            {/* HF curve — dashed ("6 3", distinct from the asymptote's "3 3") so the
                two primary curves differ by more than hue (WCAG 1.4.1) */}
            <path
              d={geom.hfPath}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinejoin="round"
              strokeDasharray="6 3"
              className="text-(--text-secondary)"
            />
            {/* FCI curve */}
            <path
              d={geom.fciPath}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinejoin="round"
              className="text-accent-dark"
            />

            {/* sparse VQE dots — land on the FCI curve */}
            {geom.vqeDots.map((d, i) => (
              <circle
                key={i}
                cx={d.x}
                cy={d.y}
                r={2.4}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.2}
                className="text-(--ink)"
              />
            ))}

            {/* equilibrium marker (minimum FCI) */}
            <circle
              cx={sx(geom.eqR)}
              cy={sy(geom.eqFci)}
              r={3}
              className="fill-success-dark"
            />

            {/* scrubber position + FCI/HF readout dots */}
            <line
              x1={markX}
              y1={PLOT.padT}
              x2={markX}
              y2={PLOT.h - PLOT.padB}
              stroke="currentColor"
              strokeWidth={1}
              className="text-(--text-tertiary)"
            />
            <circle
              cx={markX}
              cy={markHfY}
              r={3}
              className="fill-(--text-secondary)"
            />
            <circle
              cx={markX}
              cy={markFciY}
              r={3}
              className="fill-accent"
            />

            {/* axis ticks. The plot's aria-label already spells the domain and
                range out for AT; without these a sighted learner could not tell
                where 1 A sits or how deep the well is. Matches the qvqe ticks. */}
            {[rMin, rMax].map((r, i) => (
              <text
                key={`tx-${i}`}
                x={sx(r)}
                y={PLOT.h - PLOT.padB + 9}
                textAnchor={i === 0 ? "start" : "end"}
                fontSize={7}
                className="fill-(--text-secondary) font-mono"
                aria-hidden="true"
              >
                {formatFixed(r, 1)}
              </text>
            ))}
            {[yHi, yLo].map((e, i) => (
              <text
                key={`ty-${i}`}
                x={PLOT.padL - 3}
                y={i === 0 ? PLOT.padT + 6 : PLOT.h - PLOT.padB - 1}
                textAnchor="end"
                fontSize={7}
                className="fill-(--text-secondary) font-mono"
                aria-hidden="true"
              >
                {formatFixed(e, 2)}
              </text>
            ))}

            {/* axis labels (decorative) */}
            <text
              x={PLOT.padL + innerW / 2}
              y={PLOT.h - 6}
              textAnchor="middle"
              fontSize={9}
              className="fill-(--text-secondary) font-mono"
              aria-hidden="true"
            >
              {t("widgets.pes.xAxis")}
            </text>
            <text
              x={10}
              y={PLOT.padT + innerH / 2}
              textAnchor="middle"
              fontSize={9}
              transform={`rotate(-90 10 ${PLOT.padT + innerH / 2})`}
              className="fill-(--text-secondary) font-mono"
              aria-hidden="true"
            >
              {t("widgets.common.energyHa")}
            </text>
          </svg>

          {/* legend */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] font-mono text-caption">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-accent" aria-hidden="true" />
              STO-3G FCI
            </span>
            <span className="inline-flex items-center gap-1.5">
              {/* mini-SVG swatch mirrors the HF curve's dash pattern */}
              <svg width="16" height="2" viewBox="0 0 16 2" aria-hidden="true" className="inline-block">
                <line
                  x1="0"
                  y1="1"
                  x2="16"
                  y2="1"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="6 3"
                  className="text-(--text-secondary)"
                />
              </svg>
              {t("widgets.pes.restrictedHf")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full border border-(--border-accent)" aria-hidden="true" />
              VQE
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-success-dark" aria-hidden="true" />
              {t("widgets.pes.equilibrium")}
            </span>
          </div>
        </div>

        {/* Controls + readout */}
        <div className="min-w-0 sm:w-56 sm:shrink-0">
          {/* scrubber */}
          <LabeledSlider
            label="R"
            value={mark}
            min={rMin}
            max={rMax}
            // The fixture's own sampling pitch, as the sibling qham slider uses:
            // 0.01 needed ~240 arrow presses to cross the domain and put 4 of
            // every 5 stops on a pure interpolant dressed up as a data point.
            step={R_PITCH}
            onChange={setMark}
            ariaLabel={t("widgets.pes.sliderAria")}
            ariaValueText={t("widgets.pes.sliderValue", {
              r: angstromSR(mark, 2, t),
              fci: hartreeSR(readout.fci, 3, t),
              hf: hartreeSR(readout.hf, 3, t),
              gap: hartreeSR(readout.gap, 3, t),
            })}
            display={formatAngstrom(mark)}
          />

          {/* readout */}
          <dl className="mt-4 space-y-1.5 font-mono text-xs tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-accent-dark">FCI</dt>
              <dd className="text-(--ink)">{formatHartree(readout.fci)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-caption">HF</dt>
              <dd className="text-(--ink)">{formatHartree(readout.hf)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-caption">{t("widgets.pes.gap")}</dt>
              <dd className="font-semibold text-(--ink)">
                {formatHartree(readout.gap)}
              </dd>
            </div>
          </dl>

          {/* equilibrium / well-depth facts */}
          <dl className="mt-3 space-y-1.5 border-t border-(--bd) pt-3 font-mono text-xs tabular-nums text-caption">
            {/* Labelled for what these numbers ARE: readings off a curve
                sampled on a 0.05 A grid between 0.30 and 2.70 A, not converged
                molecular constants. */}
            <div className="flex items-center justify-between gap-2">
              <dt>{t("widgets.pes.lowestR")}</dt>
              <dd className="text-(--mut)">{formatAngstrom(geom.eqR)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>{t("widgets.pes.minFci")}</dt>
              <dd className="text-(--mut)">{formatHartree(geom.eqFci)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>{t("widgets.pes.fciAt", { r: formatAngstrom(rMax) })}</dt>
              <dd className="text-(--mut)">{formatHartree(geom.rightFci)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>{t("widgets.pes.depthTo", { r: formatAngstrom(rMax) })}</dt>
              <dd className="text-(--mut)">{formatHartree(geom.rightDepth)}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Teaching callout */}
      <div className="border-t border-(--bd) px-4 py-3">
        <p className="text-xs leading-relaxed text-(--mut)">
          {t("widgets.pes.callout")}
        </p>
        <p className="mt-2 text-[11px] leading-relaxed text-caption">
          {rich(t("widgets.pes.honesty"), { above: <em>{t("widgets.pes.above")}</em> })}
        </p>
      </div>
    </WidgetCard>
  );
}
