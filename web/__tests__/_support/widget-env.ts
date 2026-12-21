/**
 * What a widget needs to mount in jsdom, shared by the suites that mount
 * every widget kind. Not a suite (jest ignores _support). Import it FIRST in
 * a test file: its jest.mock calls must register before any widget module
 * loads, and ts-jest keeps import order.
 *
 *   - Monaco does not run in jsdom, so the code editor is a labelled
 *     textarea. Its own accessible name and notices are tested against the
 *     real component in __tests__/components/code-editor.test.tsx.
 *   - next/navigation has no router in a unit test.
 *   - The QPU client reports "not configured", as it does on the live site.
 *   - jsdom has no matchMedia (the reduced-motion hook reads it).
 */
import { createElement, type ComponentType } from "react";

jest.mock("next/navigation", () => ({
  usePathname: () => "/learn/01-foundations",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

jest.mock("@/components/code-editor", () => ({
  CodeEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) =>
    createElement("textarea", {
      "data-code": true,
      "aria-label": "Code editor",
      value,
      onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    }),
}));

jest.mock("@/lib/qpu-client", () => ({ __esModule: true, isQpuConfigured: jest.fn(() => false) }));

export function installMatchMedia(): void {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }));
}

type SourceWidget = ComponentType<{ source: string }>;
// Loaded with require, after the mocks above, by design.
const q = (m: string) => require(`@/components/quantum/${m}`);

/** Every fence language the lesson renderer knows, and the component it mounts. */
export const WIDGET_COMPONENTS: Record<string, SourceWidget> = {
  qsim: q("circuit-lab").CircuitLab,
  qscrub: q("wavefunction-scrubber").WavefunctionScrubber,
  qchallenge: q("challenge").Challenge,
  qpredict: q("predict-widget").PredictWidget,
  qblochtarget: q("bloch-target-widget").BlochTargetWidget,
  qcostestimate: q("cost-estimate-widget").CostEstimateWidget,
  qdebug: q("debug-circuit-widget").DebugCircuitWidget,
  qexpect: q("expectation-widget").ExpectationWidget,
  quiz: q("quiz").Quiz,
  runnable: q("runnable-editor").RunnableEditor,
  qbloch: q("bloch-builder-widget").BlochBuilder,
  qshots: q("shots-sampler").ShotsSampler,
  qcorr: q("correlation-demo").CorrelationDemo,
  qcost: q("cost-calculator").CostCalculator,
  qdevices: q("device-table").DeviceTable,
  qtopo: q("topology-explorer").TopologyExplorer,
  qnoise: q("noise-visualizer").NoiseVisualizer,
  qgrover: q("grover-visualizer").GroverVisualizer,
  qft: q("qft-visualizer").QftVisualizer,
  qdj: q("dj-demo").DjDemo,
  qoptim: q("qaoa-explorer").QaoaExplorer,
  qencode: q("encoding-explorer").EncodingExplorer,
  qkernel: q("kernel-explorer").KernelExplorer,
  qbarren: q("barren-explorer").BarrenExplorer,
  qvqc: q("vqc-trainer").VqcTrainer,
  qjw: q("jw-explorer").JwExplorer,
  qham: q("hamiltonian-explorer").HamiltonianExplorer,
  qvqe: q("vqe-explorer").VqeExplorer,
  qpes: q("pes-explorer").PesExplorer,
  qjob: q("job-explorer").JobExplorer,
  qparam: q("param-compile-explorer").ParamCompileExplorer,
  qcheckpoint: q("checkpoint-explorer").CheckpointExplorer,
  qmetrics: q("metrics-explorer").MetricsExplorer,
  qcard: q("review-card").ReviewCard,
  qscrolly: q("scrolly-section").ScrollySection,
};
