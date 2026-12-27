"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from "react";
import { cardShell, ErrorCard, EyebrowLabel } from "./error-card";
import { CodeBlock } from "../code-block";
import { useLocale } from "@/i18n";
import { translate } from "@/i18n/translate";
import type { Locale } from "@/i18n/types";
import type { FenceText } from "@/lib/agent/fence-text";
import type { QuizReviews } from "./quiz";

/**
 * Client boundary that lazily resolves a GUIDE fenced block (```q*) to its
 * interactive widget. Each widget is code-split into its own chunk via
 * next/dynamic, so a lesson page only downloads the widgets it actually renders
 * instead of all ~30. ssr:false because these widgets are browser-only (WebGL,
 * canvas, scroll, localStorage), matching the existing bloch-sphere-3d pattern;
 * a sized skeleton holds the space while the chunk loads to avoid layout shift.
 *
 * Mounting is additionally gated on APPROACH via IntersectionObserver
 * (rootMargin 400px): a lesson like 01-foundations carries 7+ live widgets
 * (WebGL2 contexts, the three.js chunk), and instantiating them all at first
 * render taxes the page before a word is read. The same height-matched
 * skeleton holds the space until the reader nears it, so layout never shifts;
 * where IntersectionObserver is unavailable (older browsers, jsdom) widgets
 * mount immediately, which also keeps the Playwright fixtures deterministic.
 *
 * The set of tokens here MUST match WIDGET_LANGS in widget-langs.ts (which the
 * Server Component renderer imports to decide widget-vs-CodeBlock). A parity test
 * in widget-fence.test.tsx guards against drift.
 */

/**
 * Shown twice before every explorable resolves (approach gate, then chunk
 * load), so it wears the exact shell it becomes: `cardShell` — the same
 * `.glass` recipe every mounted WidgetCard renders with. It used to carry the
 * pre-Instrument flat-gray recipe, which made the gray-slab -> luminous-glass
 * swap a visible pop on every lesson scroll.
 */
function WidgetSkeleton({ minH, my }: { minH: string; my: string }) {
  return (
    <div
      aria-hidden="true"
      className={`not-prose ${my} ${minH} ${cardShell}`}
    />
  );
}

/**
 * What stands in for a widget until it mounts: the activity as text. The
 * lesson renderer computes it on the server (lib/agent/fence-text.ts), so it
 * is in the exported HTML, for a reader with no script, a screen reader before
 * hydration, a text-only browser or an AI agent. It wears the skeleton's shell
 * and reserves the same height, so nothing moves when the widget arrives. The
 * question only: hints wait behind one <details> per tier, and no answer is
 * here at all. "Load activity" mounts the widget at once.
 */
function WidgetPlaceholder({
  ft,
  locale,
  minH,
  my,
  onLoad,
}: {
  ft: FenceText;
  locale: Locale;
  minH: string;
  my: string;
  onLoad: () => void;
}) {
  const id = useId();
  const tr = (key: string, values?: Record<string, string | number>) => translate(locale, key, values);
  const titleId = `${id}-title`;
  const promptId = `${id}-prompt`;
  const hintTiers = (hints: string[]) =>
    hints.map((h, n) => (
      <details key={n} className="mt-2">
        <summary className="cursor-pointer text-sm text-(--text-secondary) focus-ring rounded-control">
          {tr("agent.placeholder.hint", { n: n + 1 })}
        </summary>
        <p className="mt-1 text-sm">{h}</p>
      </details>
    ));
  // A marked question's options are sentences and its fields are labels, so
  // they are a list; a predict or expect card's are short values, so chips.
  const choices = (options: string[] | undefined, fields: string[] | undefined) =>
    (options ?? fields) && (
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm [overflow-wrap:anywhere]">
        {(options ?? fields ?? []).map((c, i) => (
          <li key={i}>{c}</li>
        ))}
      </ul>
    );
  return (
    <div
      role="group"
      aria-labelledby={ft.prompt ? `${titleId} ${promptId}` : titleId}
      data-widget-placeholder={ft.kind}
      className={`not-prose ${my} ${minH} ${cardShell} px-5 py-4 text-(--text-primary)`}
    >
      <EyebrowLabel as="h3" id={titleId} strong className="block">
        {ft.title}
      </EyebrowLabel>
      <p className="mt-1 text-sm text-(--text-secondary)">{ft.summary}</p>
      {ft.prompt && (
        <p id={promptId} className="mt-3">
          {ft.prompt}
        </p>
      )}
      {ft.facts && ft.facts.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-sm">
          {ft.facts.map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
      )}
      {ft.steps && ft.steps.length > 0 && (
        <ol className="mt-3 list-decimal pl-5 text-sm">
          {ft.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      )}
      {ft.code?.map((c, i) => (
        <div key={i} className="mt-3">
          <p className="mono-label">{c.label}</p>
          <pre className="mt-1 overflow-x-auto rounded-control border border-(--bd) px-3 py-2 font-mono text-sm">
            <code>{c.text}</code>
          </pre>
        </div>
      ))}
      {ft.kind === "qcard" && choices(ft.options, ft.fields)}
      {ft.kind !== "qcard" && ft.options && ft.options.length > 0 && (
        <>
          <p className="mono-label mt-3">{tr("agent.placeholder.options")}</p>
          <ul className="mt-1 flex flex-wrap gap-2 font-mono text-sm">
            {ft.options.map((o, i) => (
              <li key={i} className="rounded-control border border-(--bd) px-2 py-1">
                {o}
              </li>
            ))}
          </ul>
        </>
      )}
      {ft.questions && ft.questions.length > 0 && (
        <ol className="mt-3 list-decimal pl-5">
          {ft.questions.map((q) => (
            <li key={q.id} className="mt-2">
              {q.q}
              <p className="mt-1 text-sm text-(--text-secondary)">{q.facts.join(" ")}</p>
              {choices(q.options, q.fields)}
              {hintTiers(q.hints)}
            </li>
          ))}
        </ol>
      )}
      {hintTiers(ft.hints)}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={onLoad}
          className="rounded-xs border border-(--border-strong) px-3 py-1.5 text-sm font-medium hover:bg-(--surface-accent-subtle) interactive focus-ring"
        >
          {tr("agent.placeholder.load")}
        </button>
        <span className="text-sm text-(--text-secondary)">{tr("agent.placeholder.caption")}</span>
      </div>
    </div>
  );
}

const loadingFor = (minH: string, my: string) =>
  function Loading() { return <WidgetSkeleton minH={minH} my={my} />; };

const compact = "min-h-[240px]";
const medium = "min-h-[360px]";
const tall = "min-h-[460px]";
const vqe = "min-h-[520px]";

// Vertical margin, which is part of the space the skeleton reserves. Explorables
// render through WidgetCard (default `my-6`); the Rep/activity family hand-rolls
// `not-prose my-8`, so a shared skeleton margin would shift the page by 16px on
// every one of them. Each entry declares the margin its widget actually uses.
const ACTIVITY_MY = "my-8";
const DEFAULT_MY = "my-6";

interface WidgetProps {
  source: string;
  /** The language of the lesson body the widget sits in. */
  locale?: Locale;
  /** For a quiz: where each question is taught (lib/review-chapters.ts). */
  reviews?: QuizReviews;
}
type SourceWidget = ComponentType<WidgetProps>;

interface WidgetEntry {
  Widget: SourceWidget;
  /** Skeleton height, shared by the approach gate and the chunk-loading state. */
  minH: string;
  /** Skeleton margin; must match the mounted widget's own vertical margin. */
  my: string;
}

function lazyWidget(
  factory: () => Promise<{ default: SourceWidget }>,
  minH: string,
  my: string = DEFAULT_MY,
): WidgetEntry {
  return { Widget: dynamic(factory, { ssr: false, loading: loadingFor(minH, my) }), minH, my };
}

const WIDGETS: Record<string, WidgetEntry> = {
  qsim: lazyWidget(() => import("./circuit-lab").then((m) => ({ default: m.CircuitLab })), tall),
  qscrub: lazyWidget(() => import("./wavefunction-scrubber").then((m) => ({ default: m.WavefunctionScrubber })), tall),
  qchallenge: lazyWidget(() => import("./challenge").then((m) => ({ default: m.Challenge })), tall, ACTIVITY_MY),
  qpredict: lazyWidget(() => import("./predict-widget").then((m) => ({ default: m.PredictWidget })), tall, ACTIVITY_MY),
  qblochtarget: lazyWidget(() => import("./bloch-target-widget").then((m) => ({ default: m.BlochTargetWidget })), tall),
  qcostestimate: lazyWidget(() => import("./cost-estimate-widget").then((m) => ({ default: m.CostEstimateWidget })), compact),
  qdebug: lazyWidget(() => import("./debug-circuit-widget").then((m) => ({ default: m.DebugCircuitWidget })), tall, ACTIVITY_MY),
  qexpect: lazyWidget(() => import("./expectation-widget").then((m) => ({ default: m.ExpectationWidget })), medium),
  quiz: lazyWidget(() => import("./quiz").then((m) => ({ default: m.Quiz })), tall, ACTIVITY_MY),
  runnable: lazyWidget(() => import("./runnable-editor").then((m) => ({ default: m.RunnableEditor })), medium, ACTIVITY_MY),
  // No-source widgets: a props-less function component is assignable to
  // SourceWidget, so the adapter lives inside the dynamic
  // factory and the entry keeps the uniform lazyWidget shape.
  qbloch: lazyWidget(() => import("./bloch-builder-widget").then((m) => ({ default: function QBloch() { return <m.BlochBuilder />; } })), tall),
  qshots: lazyWidget(() => import("./shots-sampler").then((m) => ({ default: m.ShotsSampler })), tall),
  qcorr: lazyWidget(() => import("./correlation-demo").then((m) => ({ default: m.CorrelationDemo })), tall),
  qcost: lazyWidget(() => import("./cost-calculator").then((m) => ({ default: m.CostCalculator })), compact),
  qdevices: lazyWidget(() => import("./device-table").then((m) => ({ default: function QDevices() { return <m.DeviceTable />; } })), tall),
  qtopo: lazyWidget(() => import("./topology-explorer").then((m) => ({ default: m.TopologyExplorer })), medium),
  qnoise: lazyWidget(() => import("./noise-visualizer").then((m) => ({ default: m.NoiseVisualizer })), medium),
  qgrover: lazyWidget(() => import("./grover-visualizer").then((m) => ({ default: m.GroverVisualizer })), medium),
  qft: lazyWidget(() => import("./qft-visualizer").then((m) => ({ default: m.QftVisualizer })), medium),
  qdj: lazyWidget(() => import("./dj-demo").then((m) => ({ default: m.DjDemo })), medium),
  qoptim: lazyWidget(() => import("./qaoa-explorer").then((m) => ({ default: m.QaoaExplorer })), tall),
  qencode: lazyWidget(() => import("./encoding-explorer").then((m) => ({ default: m.EncodingExplorer })), medium),
  qkernel: lazyWidget(() => import("./kernel-explorer").then((m) => ({ default: m.KernelExplorer })), medium),
  qbarren: lazyWidget(() => import("./barren-explorer").then((m) => ({ default: m.BarrenExplorer })), medium),
  qvqc: lazyWidget(() => import("./vqc-trainer").then((m) => ({ default: m.VqcTrainer })), tall),
  qjw: lazyWidget(() => import("./jw-explorer").then((m) => ({ default: m.JwExplorer })), medium),
  qham: lazyWidget(() => import("./hamiltonian-explorer").then((m) => ({ default: m.HamiltonianExplorer })), medium),
  qvqe: lazyWidget(() => import("./vqe-explorer").then((m) => ({ default: m.VqeExplorer })), vqe),
  qpes: lazyWidget(() => import("./pes-explorer").then((m) => ({ default: m.PesExplorer })), tall),
  qjob: lazyWidget(() => import("./job-explorer").then((m) => ({ default: m.JobExplorer })), tall),
  qparam: lazyWidget(() => import("./param-compile-explorer").then((m) => ({ default: m.ParamCompileExplorer })), medium),
  qcheckpoint: lazyWidget(() => import("./checkpoint-explorer").then((m) => ({ default: m.CheckpointExplorer })), tall),
  qmetrics: lazyWidget(() => import("./metrics-explorer").then((m) => ({ default: m.MetricsExplorer })), medium),
  qcard: lazyWidget(() => import("./review-card").then((m) => ({ default: m.ReviewCard })), compact, ACTIVITY_MY),
  qscrolly: lazyWidget(() => import("./scrolly-section").then((m) => ({ default: m.ScrollySection })), tall),
};

/** Token keys the registry actually handles — used by the parity test. */
export const REGISTERED_WIDGET_LANGS = Object.keys(WIDGETS);

/**
 * One widget's blast radius. Every widget is a lazily-fetched chunk, and a
 * rejected import rethrows during render — the realistic trigger being a page
 * held open across a deploy, since the static export ships content-hashed
 * chunk filenames and the approach gate defers the fetch until the reader
 * nears the widget (so the stale-chunk window is the whole reading session).
 * Render-time throws from the kernel (chart-utils' `extent()` on an empty
 * array, math.ts' unknown-gate guard) land here too. Without a boundary any of
 * those unmounts the entire lesson route, prose included; with one, the single
 * widget degrades to the shared failure card and the lesson keeps rendering.
 *
 * Class component because getDerivedStateFromError is the only React API for
 * this — no new dependency. It sits at the single registry call site, so all
 * 36 widgets are covered at once.
 */
/** The boundary's card. A function, so its fallback wording can follow the reader's language. */
function BoundaryError({ label, message }: { label: string; message: string }) {
  const { t } = useLocale();
  return <ErrorCard label={label} message={message || t("widgets.error.failedToLoad")} />;
}

class WidgetErrorBoundary extends React.Component<
  { label: string; children: ReactNode },
  { message: string | null }
> {
  state: { message: string | null } = { message: null };

  static getDerivedStateFromError(error: unknown): { message: string } {
    const raw = error instanceof Error ? error.message : String(error);
    // Empty when the error carried no text: BoundaryError words that case.
    return { message: raw };
  }

  render() {
    if (this.state.message !== null) {
      return <BoundaryError label={this.props.label} message={this.state.message} />;
    }
    return this.props.children;
  }
}

/** Widgets come alive this far before they scroll into view. */
const APPROACH_ROOT_MARGIN = "400px 0px";

/** The element id a lesson wraps a check's widget in, when the address bar names it. */
function hashNames(anchor: string | undefined): boolean {
  if (!anchor || typeof window === "undefined") return false;
  return decodeURIComponent(window.location.hash.slice(1)) === anchor;
}

export function WidgetFence({
  language,
  source,
  text,
  locale = "en",
  reviews,
}: {
  language: string;
  source: string;
  /** The widget as text (lib/agent/fence-text.ts), shown until it mounts. */
  text?: FenceText;
  /** The language of the lesson body this widget sits in. */
  locale?: Locale;
  reviews?: QuizReviews;
}) {
  const entry = WIDGETS[language] as WidgetEntry | undefined;
  const gateRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const byLink = useRef(false);

  // A link to a check (#check-…) mounts it at once, on arrival and on every
  // hash change, so it is ready to answer when the page lands on it. It
  // opens the check; it never fills in or submits an answer.
  const anchor = text?.anchor;
  useEffect(() => {
    if (!entry || near || !anchor) return;
    const onHash = () => {
      if (!hashNames(anchor)) return;
      byLink.current = true;
      setNear(true);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [entry, near, anchor]);

  // Once a check opened by a link has mounted, bring it into view: the page
  // placed the reader before the widget took its height.
  useEffect(() => {
    if (!near || !byLink.current || !anchor) return;
    byLink.current = false;
    const frame = requestAnimationFrame(() => {
      document.getElementById(anchor)?.scrollIntoView?.({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [near, anchor]);

  useEffect(() => {
    if (!entry || near) return;
    // No IntersectionObserver (older browsers, jsdom): mount immediately. The
    // synchronous setState is deliberate — this is a one-shot fallback that
    // must not leave the widget permanently gated.
    if (typeof IntersectionObserver === "undefined" || !gateRef.current) {
      setNear(true);
      return;
    }
    const el = gateRef.current;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: APPROACH_ROOT_MARGIN },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [entry, near]);

  if (!entry) {
    // An unregistered q* token falls back to an ordinary fence. Routed through
    // CodeBlock rather than a hand-written <pre>: that string was a third copy
    // of the dark-slab recipe, and the copy button, language chip and keyboard
    // scroll-region exposure every other fence gets were missing from it.
    return (
      <CodeBlock rawText={source} language={language}>
        <code>{source}</code>
      </CodeBlock>
    );
  }
  if (!near) {
    // Identical skeleton to the chunk-loading state, so the approach gate is
    // invisible in the layout: gate skeleton -> loading skeleton -> widget.
    return (
      <div ref={gateRef} data-widget-gate={language}>
        {text ? (
          <WidgetPlaceholder ft={text} locale={locale} minH={entry.minH} my={entry.my} onLoad={() => setNear(true)} />
        ) : (
          <WidgetSkeleton minH={entry.minH} my={entry.my} />
        )}
      </div>
    );
  }
  return (
    <WidgetErrorBoundary label={language}>
      <entry.Widget source={source} locale={locale} {...(reviews ? { reviews } : {})} />
    </WidgetErrorBoundary>
  );
}
