/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import type { ComponentType } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { LocaleProvider, LOCALE_STORAGE_KEY, flattenKeys, translate } from "@/i18n";
import { en } from "@/i18n/locales/en";
import { REGISTERED_WIDGET_LANGS } from "@/components/quantum/widget-fence";

import { CircuitLab } from "@/components/quantum/circuit-lab";
import { WavefunctionScrubber } from "@/components/quantum/wavefunction-scrubber";
import { Challenge } from "@/components/quantum/challenge";
import { PredictWidget } from "@/components/quantum/predict-widget";
import { BlochTargetWidget } from "@/components/quantum/bloch-target-widget";
import { CostEstimateWidget } from "@/components/quantum/cost-estimate-widget";
import { DebugCircuitWidget } from "@/components/quantum/debug-circuit-widget";
import { ExpectationWidget } from "@/components/quantum/expectation-widget";
import { Quiz } from "@/components/quantum/quiz";
import { RunnableEditor } from "@/components/quantum/runnable-editor";
import { BlochBuilder } from "@/components/quantum/bloch-builder-widget";
import { ShotsSampler } from "@/components/quantum/shots-sampler";
import { CorrelationDemo } from "@/components/quantum/correlation-demo";
import { CostCalculator } from "@/components/quantum/cost-calculator";
import { DeviceTable } from "@/components/quantum/device-table";
import { TopologyExplorer } from "@/components/quantum/topology-explorer";
import { NoiseVisualizer } from "@/components/quantum/noise-visualizer";
import { GroverVisualizer } from "@/components/quantum/grover-visualizer";
import { QftVisualizer } from "@/components/quantum/qft-visualizer";
import { DjDemo } from "@/components/quantum/dj-demo";
import { QaoaExplorer } from "@/components/quantum/qaoa-explorer";
import { EncodingExplorer } from "@/components/quantum/encoding-explorer";
import { KernelExplorer } from "@/components/quantum/kernel-explorer";
import { BarrenExplorer } from "@/components/quantum/barren-explorer";
import { VqcTrainer } from "@/components/quantum/vqc-trainer";
import { JwExplorer } from "@/components/quantum/jw-explorer";
import { HamiltonianExplorer } from "@/components/quantum/hamiltonian-explorer";
import { VqeExplorer } from "@/components/quantum/vqe-explorer";
import { PesExplorer } from "@/components/quantum/pes-explorer";
import { JobExplorer } from "@/components/quantum/job-explorer";
import { ParamCompileExplorer } from "@/components/quantum/param-compile-explorer";
import { CheckpointExplorer } from "@/components/quantum/checkpoint-explorer";
import { MetricsExplorer } from "@/components/quantum/metrics-explorer";
import { ReviewCard } from "@/components/quantum/review-card";
import { ScrollySection } from "@/components/quantum/scrolly-section";
import { PlaygroundBench } from "@/components/playground/playground-bench";
import { PlaygroundHeader } from "@/components/playground/playground-header";
import { RunbookDashboard } from "@/components/runbook-dashboard";
import { SectionCard } from "@/components/section-card";
import { CodeBlock } from "@/components/code-block";
import { compileToQasm, QASM_SUBMIT_BYTE_CAP } from "@/lib/compile-qasm";
import { parseProgram } from "@/components/quantum/qsim-dsl";
import { DEFAULT_SOURCE } from "@/components/playground/playground-bench";
import { recordActivity } from "@/lib/activity-log";
import { H2 } from "@/components/quantum/h2-data";

/**
 * A SPANISH READER'S HANDS-ON LAYER IS IN SPANISH.
 *
 * The defect this exists for: 40 of the 43 widget components never asked for
 * the reader's language, so under the Spanish interface every eyebrow, button,
 * verdict, grader message and aria-label was English, on top of Spanish
 * prose. The words now live in the dictionary (`widgets.*`), and this suite
 * mounts every widget family under Spanish, with a real block from the
 * Spanish lessons, and reads back what a reader and a screen reader get.
 *
 * Two lists fail it:
 *
 *   ENGLISH_CONTROLS  the control words the audit named, by hand. A widget
 *                     that renders one of them, anywhere, fails.
 *   the dictionary    every English `widgets.*` sentence whose Spanish twin
 *                     differs. A widget that renders one verbatim fails, so
 *                     a component that words itself through the English
 *                     fallback is caught without anyone adding it to a list.
 *
 * A string that is new AND hardcoded is in neither list; that is what
 * widget-source-english.test.ts is for, which reads the source instead.
 */

jest.mock("next/navigation", () => ({
  usePathname: () => "/learn/01-foundations",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

// Monaco does not run in jsdom, so here the editor is a plain textarea. Its
// own words (the name it gives Monaco, the keyboard hint, its notices) are
// read from the real component in __tests__/components/code-editor.test.tsx.
jest.mock("@/components/code-editor", () => ({
  CodeEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea data-code value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

jest.mock("@/lib/qpu-client", () => ({ __esModule: true, isQpuConfigured: jest.fn(() => false) }));

// jsdom does not implement matchMedia; the reduced-motion hook needs it.
beforeAll(() => {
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
});

type SourceWidget = ComponentType<{ source: string }>;

/** Every fence language the lesson renderer knows, and the component it mounts. */
const FAMILIES: Record<string, SourceWidget> = {
  qsim: CircuitLab,
  qscrub: WavefunctionScrubber,
  qchallenge: Challenge,
  qpredict: PredictWidget,
  qblochtarget: BlochTargetWidget,
  qcostestimate: CostEstimateWidget,
  qdebug: DebugCircuitWidget,
  qexpect: ExpectationWidget,
  quiz: Quiz,
  runnable: RunnableEditor,
  qbloch: BlochBuilder as SourceWidget,
  qshots: ShotsSampler,
  qcorr: CorrelationDemo,
  qcost: CostCalculator,
  qdevices: DeviceTable as SourceWidget,
  qtopo: TopologyExplorer,
  qnoise: NoiseVisualizer,
  qgrover: GroverVisualizer,
  qft: QftVisualizer,
  qdj: DjDemo,
  qoptim: QaoaExplorer,
  qencode: EncodingExplorer,
  qkernel: KernelExplorer,
  qbarren: BarrenExplorer,
  qvqc: VqcTrainer,
  qjw: JwExplorer,
  qham: HamiltonianExplorer,
  qvqe: VqeExplorer,
  qpes: PesExplorer,
  qjob: JobExplorer,
  qparam: ParamCompileExplorer,
  qcheckpoint: CheckpointExplorer,
  qmetrics: MetricsExplorer,
  qcard: ReviewCard,
  qscrolly: ScrollySection,
};

/** The first block of each fence language in the Spanish lessons. */
function spanishBlocks(): Record<string, string> {
  const root = join(__dirname, "..", "..", "..");
  const out: Record<string, string> = {};
  for (const dir of readdirSync(root).sort()) {
    let guide: string;
    try {
      guide = readFileSync(join(root, dir, "GUIDE.es.md"), "utf8");
    } catch {
      continue;
    }
    const fence = /^```([a-z]+)\n([\s\S]*?)^```$/gm;
    for (let m = fence.exec(guide); m; m = fence.exec(guide)) {
      if (!(m[1] in out)) out[m[1]] = m[2];
    }
  }
  return out;
}

const BLOCKS = spanishBlocks();

/**
 * The control words the audit found in English under `lang=es`, and their
 * neighbours. Whole words, so "Correcto" does not trip "Correct".
 */
const ENGLISH_CONTROLS: RegExp[] = [
  /\bCheck\b/,
  /\bCheck position\b/,
  /\bLock in\b/,
  /\bFix the circuit\b/,
  /\bAllowed gates\b/,
  /\bYour turn\b/,
  /\bYour circuit\b/,
  /\bPredict\b/,
  /\bSolved\b/,
  /\bFixed\b/,
  /\bNot quite\b/,
  /\bCorrect\b/,
  /\bCould not check\b/,
  /\bOn target\b/,
  /\bSimulated outcome\b/,
  /\bExpectation value\b/,
  /\bCost estimate\b/,
  /\bItemized\b/,
  /\bRun it yourself\b/,
  /\bRun\b/,
  /\bRunning\b/,
  /\bReset\b/,
  /\bMeasure\b/,
  /\bCopy state\b/,
  /\bShow answer\b/,
  /\bHint\b/,
  /\bSelf-check\b/,
  /\bRecall\b/,
  /\bradians\b/,
  /\bpercent\b/,
  /\bqubits?\b/,
  /\bshots\b/,
  /\biterations?\b/,
  /\bMost likely outcome\b/,
  /\bBloch vector\b/,
  /\bQuantum circuit\b/,
  /\bStep through\b/,
  /\bPause animation\b/,
  /\bPlay animation\b/,
  /\bDevices?\b/,
  /\bTechnology\b/,
  /\bOnline\b/,
  /\bRetired\b/,
  /\bSort by\b/,
  /\bLive circuit\b/,
  /\bWalkthrough\b/,
  /\bOptimize\b/,
  /\bStream\b/,
  /\bTrain\b/,
];

/**
 * English that is right to leave, wherever it appears: the names of things.
 * Each entry is removed from a string before the control words are tried.
 */
const NAMES_LEFT_IN_ENGLISH: RegExp[] = [
  // A Braket product name and an API name.
  /Hybrid Jobs?/g,
  /save_job_checkpoint|load_job_checkpoint|log_metric|stopping_condition|maxRuntimeInSeconds/g,
];

/**
 * Data shown as recorded. The H2 fixture carries a line about how it was
 * generated (script name, method, units); qham prints it under its own,
 * translated, sentence.
 */
const DATA_LEFT_IN_ENGLISH = new Set<string>([H2.provenance]);

/** Every English `widgets.*` sentence whose Spanish twin differs. */
const DICTIONARY_ENGLISH = new Set(
  flattenKeys(en)
    .filter((key) => key.startsWith("widgets."))
    .flatMap((key) => [1, 2].map((count) => [key, count] as const))
    .filter(([key, count]) => translate("en", key, undefined, count) !== translate("es", key, undefined, count))
    .map(([key, count]) => translate("en", key, undefined, count))
    // A sentence with a slot is never rendered verbatim; a one-word label can
    // be a name the lesson's own Spanish block uses.
    .filter((text) => !text.includes("{{") && /\s/.test(text.trim())),
);

/** What a reader and a screen reader get: text nodes and the naming attributes. */
function visibleStrings(root: HTMLElement): string[] {
  const out: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    // The learner's own code, the lesson's own code, and what Python printed.
    if (parent?.closest("textarea, pre, code, [data-code], [data-lesson-content]")) continue;
    const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
    if (text) out.push(text);
  }
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("*"))) {
    for (const attr of ["aria-label", "title", "placeholder", "aria-valuetext", "alt"]) {
      const value = el.getAttribute(attr);
      if (value) out.push(value.replace(/\s+/g, " ").trim());
    }
  }
  return out;
}

/**
 * The words the lesson's author wrote into the block (a prompt, an option, a
 * hint), which are the lesson's to translate and are Spanish in GUIDE.es.md.
 * They are kept out of the scan so an author's "Bell" or a gate name in a
 * prompt cannot fail a test about the widget's own words.
 */
function authored(source: string): Set<string> {
  const out = new Set<string>();
  const visit = (value: unknown) => {
    if (typeof value === "string") out.add(value.replace(/\s+/g, " ").trim());
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === "object") Object.values(value).forEach(visit);
  };
  try {
    visit(JSON.parse(source));
  } catch {
    // Not JSON (a qsim circuit, Python): the block is code, already skipped.
  }
  return out;
}

function englishIn(root: HTMLElement, source = ""): string[] {
  const fromAuthor = authored(source);
  const hits: string[] = [];
  for (const text of visibleStrings(root)) {
    if (fromAuthor.has(text)) continue;
    if ([...DATA_LEFT_IN_ENGLISH].some((data) => text.includes(data))) continue;
    if (DICTIONARY_ENGLISH.has(text)) {
      hits.push(`dictionary English rendered: "${text}"`);
      continue;
    }
    let bare = text;
    for (const name of NAMES_LEFT_IN_ENGLISH) bare = bare.replace(name, "");
    for (const control of ENGLISH_CONTROLS) {
      if (control.test(bare)) hits.push(`${control} in "${text}"`);
    }
  }
  return hits;
}

function mount(ui: React.ReactElement) {
  return render(<LocaleProvider>{ui}</LocaleProvider>);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem(LOCALE_STORAGE_KEY, "es");
});

describe("the widget registry and this suite", () => {
  it("mounts every fence language the lesson renderer knows", () => {
    expect(Object.keys(FAMILIES).sort()).toEqual([...REGISTERED_WIDGET_LANGS].sort());
  });

  it("finds a block for each of them in the Spanish lessons", () => {
    expect(Object.keys(FAMILIES).filter((lang) => !(lang in BLOCKS))).toEqual([]);
  });

  it("has a dictionary to hold a widget's words to", () => {
    expect(DICTIONARY_ENGLISH.size).toBeGreaterThan(150);
  });
});

describe("each widget family, mounted for a Spanish reader", () => {
  it.each(Object.keys(FAMILIES))("%s shows no English control", (lang) => {
    const Widget = FAMILIES[lang];
    const source = BLOCKS[lang];
    const { container } = mount(<Widget source={source} />);
    // A block that failed to parse renders the error card, which would pass
    // this scan with nothing on it.
    expect(container.querySelector("[data-widget-error]")).toBeNull();
    expect(visibleStrings(container).length).toBeGreaterThan(0);
    expect(englishIn(container, source)).toEqual([]);
  });
});

describe("what a widget says after the learner acts", () => {
  it("a prediction: the lock button, the verdict and the reveal", () => {
    const source = BLOCKS.qpredict;
    const { container } = mount(<PredictWidget source={source} />);
    const lock = screen.getByRole("button", { name: "Fijar predicción" });
    const option = container.querySelector<HTMLButtonElement>("fieldset button");
    expect(option).not.toBeNull();
    fireEvent.click(option!);
    fireEvent.click(lock);
    expect(screen.getAllByText("Resultado simulado").length).toBeGreaterThan(0);
    expect(container.textContent).toMatch(/Correcto|No del todo/);
    expect(englishIn(container, source)).toEqual([]);
  });

  it("an expectation value: the verdict line carries the value in Spanish", () => {
    const source = BLOCKS.qexpect;
    const { container } = mount(<ExpectationWidget source={source} />);
    fireEvent.click(container.querySelector<HTMLButtonElement>("fieldset button")!);
    fireEvent.click(screen.getByRole("button", { name: "Fijar predicción" }));
    expect(container.textContent).toMatch(/(Correcto|No del todo): .+ = -?\d/);
    expect(screen.getByText("La historia de un solo disparo")).toBeInTheDocument();
    expect(englishIn(container, source)).toEqual([]);
  });

  it("a cost estimate: the itemized panel", () => {
    const source = BLOCKS.qcostestimate;
    const { container } = mount(<CostEstimateWidget source={source} />);
    fireEvent.click(container.querySelector<HTMLButtonElement>("fieldset button")!);
    fireEvent.click(screen.getByRole("button", { name: "Fijar estimación" }));
    expect(screen.getByText("Desglose")).toBeInTheDocument();
    expect(container.textContent).toMatch(/esta ejecución cuesta \$/);
    expect(englishIn(container, source)).toEqual([]);
  });

  it("a challenge: an empty Check, a syntax slip and a miss", () => {
    const source = BLOCKS.qchallenge;
    const { container } = mount(<Challenge source={source} />);
    expect(screen.getByText("Tu turno")).toBeInTheDocument();
    const editor = screen.getByRole("textbox", { name: "Tu circuito" });
    const check = screen.getByRole("button", { name: "Comprobar" });

    fireEvent.change(editor, { target: { value: "" } });
    fireEvent.click(check);
    expect(screen.getByText("No se pudo comprobar")).toBeInTheDocument();
    expect(englishIn(container, source)).toEqual([]);

    // The parser's own message, worded by the grader.
    fireEvent.change(editor, { target: { value: "H" } });
    fireEvent.click(check);
    expect(screen.getByText("Tu circuito: H necesita un cúbit objetivo, como en H 0")).toBeInTheDocument();
    expect(englishIn(container, source)).toEqual([]);

    fireEvent.change(editor, { target: { value: "FOO 0" } });
    fireEvent.click(check);
    expect(container.textContent).toContain('puerta desconocida "FOO"');
    expect(englishIn(container, source)).toEqual([]);
  });

  it("a circuit to fix: Check on the untouched circuit, then Reset", () => {
    const source = BLOCKS.qdebug;
    const { container } = mount(<DebugCircuitWidget source={source} />);
    expect(screen.getByText("Corrige el circuito")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Comprobar" }));
    expect(screen.getByText("No del todo")).toBeInTheDocument();
    expect(container.textContent).toContain("Aún no has cambiado el error");
    fireEvent.click(screen.getByRole("button", { name: "Volver al circuito con el error" }));
    expect(englishIn(container, source)).toEqual([]);
  });

  it("a Bloch target: a miss names the distance", () => {
    const source = BLOCKS.qblochtarget;
    const { container } = mount(<BlochTargetWidget source={source} />);
    fireEvent.click(screen.getByRole("button", { name: "Comprobar posición" }));
    expect(container.textContent).toMatch(/Te desvías [\d.]+°, fuera de la tolerancia de [\d.]+°\./);
    expect(englishIn(container, source)).toEqual([]);
  });

  it("the shots sampler after a run, and the correlation demo after a measurement", () => {
    const shots = mount(<ShotsSampler source={BLOCKS.qshots} />);
    fireEvent.click(screen.getByRole("button", { name: "Ejecutar" }));
    expect(shots.container.textContent).toMatch(/Se muestrearon [\d,]+ disparos/);
    expect(englishIn(shots.container)).toEqual([]);
    shots.unmount();

    const corr = mount(<CorrelationDemo source={BLOCKS.qcorr} />);
    fireEvent.click(screen.getByRole("button", { name: "Medir" }));
    expect(corr.container.textContent).toContain("1 medición");
    expect(englishIn(corr.container, BLOCKS.qcorr)).toEqual([]);
  });

  it("the trainers and optimizers after their button", () => {
    jest.useFakeTimers();
    try {
      const vqc = mount(<VqcTrainer source={BLOCKS.qvqc} />);
      fireEvent.click(screen.getByRole("button", { name: /^Entrenar/ }));
      expect(englishIn(vqc.container)).toEqual([]);
      vqc.unmount();

      const metrics = mount(<MetricsExplorer source={BLOCKS.qmetrics} />);
      fireEvent.click(screen.getByRole("button", { name: "Transmitir" }));
      act(() => {
        jest.advanceTimersByTime(60_000);
      });
      expect(metrics.container.textContent).toMatch(/objetivo (no )?alcanzado/);
      expect(englishIn(metrics.container)).toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("the pages around the lessons", () => {
  it("the playground: its heading, its panels and a syntax error", () => {
    const { container } = mount(
      <>
        <PlaygroundHeader />
        <PlaygroundBench />
      </>,
    );
    expect(screen.getByText("Entorno de pruebas")).toBeInTheDocument();
    for (const panel of ["Componer", "Estado", "Muestreo", "Circuitos guardados"]) {
      expect(screen.getAllByText(panel).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("button", { name: "Par de Bell" })).toBeInTheDocument();
    expect(englishIn(container)).toEqual([]);

    fireEvent.change(screen.getByRole("textbox", { name: "Código fuente del circuito en qsim" }), {
      target: { value: "CNOT 0" },
    });
    expect(container.textContent).toContain("CNOT necesita un cúbit de control y uno objetivo");
    expect(englishIn(container)).toEqual([]);

    // Saving with no name: the store's refusal, worded for the reader.
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByText("ponle un nombre al circuito")).toBeInTheDocument();
  });

  it("the playground's export: the byte line, which carries slots", () => {
    // A sentence with a slot is never rendered verbatim, so the dictionary
    // scan cannot catch this one in English. It is read for itself.
    const { container } = mount(<PlaygroundBench />);
    const compiled = compileToQasm(parseProgram(DEFAULT_SOURCE), Math.PI / 2);
    if (!compiled.ok) throw new Error("the default circuit must compile");
    expect(
      screen.getByText(
        `${compiled.bytes.toLocaleString("en-US")} bytes — límite de envío ${QASM_SUBMIT_BYTE_CAP.toLocaleString("en-US")} bytes`,
      ),
    ).toBeInTheDocument();
    expect(container.textContent).not.toContain("submit cap");
    expect(screen.getByRole("button", { name: "Descargar .qasm" })).toBeInTheDocument();
  });

  it("a saved circuit's date follows the site's language, and counts keep one grouping", () => {
    const date = jest.spyOn(Date.prototype, "toLocaleDateString");
    const number = jest.spyOn(Number.prototype, "toLocaleString");
    try {
      mount(<PlaygroundBench />);
      fireEvent.change(screen.getByRole("textbox", { name: "Nombre del circuito" }), {
        target: { value: "Bell" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
      expect(screen.getByRole("button", { name: /Cargar/ })).toBeInTheDocument();
      // Never the browser's default: every call names a locale.
      expect(date).toHaveBeenCalled();
      for (const call of date.mock.calls) expect(call[0]).toBe("es-MX");
      expect(number).toHaveBeenCalled();
      for (const call of number.mock.calls) expect(call[0]).toBe("en-US");
    } finally {
      date.mockRestore();
      number.mockRestore();
    }
  });

  it("a lesson's code fence: the copy, wrap and scroll-region names", () => {
    const { container } = mount(
      <CodeBlock rawText="x = 1" language="python">
        <code>x = 1</code>
      </CodeBlock>,
    );
    expect(screen.getByRole("button", { name: "Copiar el fragmento de python" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Activar o desactivar el ajuste de línea" })).toBeInTheDocument();
    for (const el of Array.from(container.querySelectorAll("[aria-label]"))) {
      expect(el.getAttribute("aria-label")).not.toMatch(/Copy|Toggle|word wrap|snippet/i);
    }
    expect(englishIn(container)).toEqual([]);
  });

  it("a code fence with no language is named as code, in Spanish", () => {
    mount(
      <CodeBlock rawText="x">
        <code>x</code>
      </CodeBlock>,
    );
    expect(screen.getByRole("button", { name: "Copiar el fragmento de código" })).toBeInTheDocument();
  });

  it("the runbook: its heading and the ledger's labels", () => {
    recordActivity(Date.now());
    const { container } = mount(<RunbookDashboard />);
    expect(screen.getByText("Dominio")).toBeInTheDocument();
    expect(screen.getByText("Racha semanal")).toBeInTheDocument();
    expect(screen.getByText("Últimas 26 semanas")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(
      /Mastery|Week streak|kept sharp|Last \d+ weeks|no activity|View active days|earn a freeze/,
    );
    for (const label of Array.from(container.querySelectorAll("[aria-label]"))) {
      expect(label.getAttribute("aria-label")).not.toMatch(/Activity|weeks|active on/);
    }
    for (const cell of Array.from(container.querySelectorAll("[title]")).slice(-7)) {
      expect(cell.getAttribute("title")).toMatch(/: (activo|sin actividad)$/);
    }
  });

  it("a section card names its section in Spanish", () => {
    mount(
      <SectionCard slug="01-foundations" index={2} title="Fundamentos" summary="Resumen" notebookCount={5} />,
    );
    expect(screen.getByRole("link")).toHaveAccessibleName("Fundamentos, sección 02");
  });
});

describe("the same widgets for an English reader", () => {
  // The Spanish scan above would pass on a widget that rendered nothing in
  // either language. This is the other half: the words are still there.
  it("keeps the control words the lessons and the e2e specs name", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    const predict = mount(<PredictWidget source={BLOCKS.qpredict} />);
    expect(screen.getByRole("button", { name: "Lock in prediction" })).toBeInTheDocument();
    expect(screen.getByText("Predict")).toBeInTheDocument();
    predict.unmount();

    const challenge = mount(<Challenge source={BLOCKS.qchallenge} />);
    expect(screen.getByRole("button", { name: "Check" })).toBeInTheDocument();
    expect(screen.getByText("Your turn")).toBeInTheDocument();
    challenge.unmount();

    mount(<DebugCircuitWidget source={BLOCKS.qdebug} />);
    expect(screen.getByText("Fix the circuit")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset to the broken circuit" })).toBeInTheDocument();
  });
});
