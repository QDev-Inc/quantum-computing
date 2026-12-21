/**
 * @jest-environment jsdom
 */
import { render, renderHook } from "@testing-library/react";
import { flattenKeys, rich, translate, translateEn, useLocale, type TFunction } from "@/i18n";
import { en } from "@/i18n/locales/en";
import { es } from "@/i18n/locales/es";
import { lookup } from "@/i18n/translate";
import { parseProgram } from "@/components/quantum/qsim-dsl";
import { gradeTs } from "@/lib/challenge-grade";
import { debugTruth, gradeDebug } from "@/lib/debug-circuit-grade";
import type { ChallengeSpec } from "@/lib/challenge-schema";
import type { DebugCircuitSpec } from "@/lib/debug-circuit-schema";
import { runtimeNotice, RUNTIME_NOTICE_KEYS } from "@/lib/python-notice";
import {
  BOOT_UNREACHABLE_MESSAGE,
  CRASH_MESSAGE,
  PY_BOOT_FAILURE_PREFIX,
  PY_BOOT_NOTICE,
  PY_BOOT_SLOW_NOTICE,
  PY_RUNNING_NOTICE,
  PY_RUNNING_SLOW_NOTICE,
  RESET_MESSAGE,
  timeoutMessage,
} from "@/lib/pyodide-runtime";
import { costLabel } from "@/components/quantum/cost";
import { angstromSR, blochVectorSR, hartreeSR, percentSR } from "@/components/quantum/format";
import { DEVICES } from "@/components/quantum/devices";
import { TECHNOLOGIES } from "@/components/quantum/device-table";
import { ORACLES } from "@/components/quantum/deutsch-jozsa";
import { CHANNELS } from "@/components/quantum/noise-visualizer";
import { TOPOLOGIES } from "@/components/quantum/topology-explorer";
import { ENCODINGS } from "@/components/quantum/encoding-explorer";
import { MAPS } from "@/components/quantum/kernel-explorer";
import { METRIC_PHASES } from "@/components/quantum/metrics-explorer";
import { PALETTE } from "@/components/playground/palette";
import { PRESETS } from "@/components/playground/compose-panel";
import { saveCircuit } from "@/lib/circuit-store";
import { challengeReviewAnswer } from "@/lib/challenge-review";
import { blochTargetReviewAnswer } from "@/lib/bloch-target-grade";

jest.mock("@/lib/qpu-client", () => ({ __esModule: true, isQpuConfigured: jest.fn(() => false) }));

/**
 * The widget layer's words, held to three promises.
 *
 *   1. English is what it was. The move to the dictionary changed where a
 *      sentence is stored, not one character of it. The strings below are
 *      copied from the source as it stood before the move.
 *   2. Words that are picked by a data value (a device's technology, a noise
 *      channel, a preset's name) have an entry for every value the data
 *      holds, in both languages. A value with no entry would render its key.
 *   3. The pure helpers that word something for the learner (the graders, the
 *      circuit parser, the Python runtime's notices) follow the translator
 *      they are handed, and default to English when handed none.
 */

const tEs: TFunction = (key, values, count) => translate("es", key, values, count);

const has = (key: string) => lookup(en, key) !== undefined && lookup(es, key) !== undefined;

describe("English is byte for byte what the widgets rendered before", () => {
  const pinned: [string, string, Record<string, string | number>?, number?][] = [
    ["widgets.common.check", "Check"],
    ["widgets.common.lockPrediction", "Lock in prediction"],
    ["widgets.common.allowedGates", "Allowed gates:"],
    ["widgets.debug.eyebrow", "Fix the circuit"],
    ["widgets.challenge.eyebrow", "Your turn"],
    ["widgets.predict.eyebrow", "Predict"],
    ["widgets.verdict.solved", "Solved"],
    ["widgets.verdict.wrong", "Not quite"],
    ["widgets.verdict.error", "Could not check"],
    ["widgets.verdict.correct", "Correct"],
    ["widgets.verdict.fixed", "Fixed"],
    ["widgets.common.copyState", "Copy state notation"],
    ["widgets.common.copyPython", "Copy state as runnable Python"],
    ["widgets.expect.correct", "Correct — ⟨Z0⟩ = 1.00.", { label: "⟨Z0⟩", value: "1.00" }],
    ["widgets.expect.wrong", "Not quite — ⟨Z0⟩ = 1.00.", { label: "⟨Z0⟩", value: "1.00" }],
    ["widgets.costEstimate.correct", "Correct — this run costs $30.30.", { cost: "$30.30" }],
    ["widgets.predict.wrong", "Not quite — compare the simulated outcome above."],
    ["widgets.best.solved", "Solved in 1 gate", undefined, 1],
    ["widgets.best.solved", "Solved in 3 gates", undefined, 3],
    ["widgets.best.fixed", "Fixed in 2 gates", undefined, 2],
    ["widgets.best.match", " — your best is 2. Can you match it?", { best: 2 }],
    ["widgets.common.qubits", "1 qubit", undefined, 1],
    ["widgets.common.qubits", "2 qubits", undefined, 2],
    ["widgets.circuit.aria", "Quantum circuit: 2 qubits, depth 2. H q0; CNOT q0→q1. All qubits measured.", { depth: 2, list: "H q0; CNOT q0→q1" }, 2],
    ["widgets.circuit.ariaEmpty", "Quantum circuit: 1 qubit, no gates. All qubits measured.", undefined, 1],
    ["widgets.calc.taskFee", "Task fee — 2 tasks at 0.3000 each", { tasks: "2 tasks", rate: "0.3000" }],
    ["widgets.topology.swaps", "0 SWAPs", undefined, 0],
    ["widgets.topology.swaps", "1 SWAP", undefined, 1],
    ["widgets.ham.reduction", "4 qubits / 15 terms \u00a0->\u00a0 1 qubit / 3 terms"],
    ["widgets.runbook.freezes", "1 freeze earned, in reserve", undefined, 1],
    ["widgets.runbook.freezes", "3 freezes earned, in reserve", undefined, 3],
    ["widgets.error.withMessage", "qsim parse error: bad", { label: "qsim parse", message: "bad" }],
  ];

  // One argument per row: a row shorter than the callback's arity would have
  // jest pass its `done` callback in the gap.
  it.each(pinned.map((row) => [`${row[0]} -> ${row[1]}`, row] as const))("%s", (_name, row) => {
    const [key, expected, values, count] = row;
    expect(translateEn(key, values, count)).toBe(expected);
  });
});

describe("words picked by a data value have an entry for every value", () => {
  it("devices: technology, connectivity, status and the filter's All", () => {
    for (const name of TECHNOLOGIES) expect(has(`widgets.devices.technology.${name}`)).toBe(true);
    for (const d of DEVICES) {
      expect(has(`widgets.devices.technology.${d.technology}`)).toBe(true);
      expect(has(`widgets.devices.connectivity.${d.connectivity}`)).toBe(true);
      expect(has(`widgets.devices.status.${d.status}`)).toBe(true);
      expect(has(`widgets.devices.statusTitle.${d.status}`)).toBe(true);
      if (d.note) {
        expect(has(`widgets.devices.notes.${d.note}`)).toBe(true);
        expect(translateEn(`widgets.devices.notes.${d.note}`)).toBe(d.note);
      }
      // English is the data's own word, so the table reads as it did.
      expect(translateEn(`widgets.devices.technology.${d.technology}`)).toBe(d.technology);
      expect(translateEn(`widgets.devices.connectivity.${d.connectivity}`)).toBe(d.connectivity);
    }
  });

  it("the Deutsch-Jozsa oracles, worded in English as the kernel names them", () => {
    for (const [key, oracle] of Object.entries(ORACLES)) {
      expect(translateEn(`widgets.dj.oracles.${key}`)).toBe(oracle.label);
      expect(tEs(`widgets.dj.oracles.${key}`)).not.toBe(`widgets.dj.oracles.${key}`);
    }
  });

  it("noise channels, topologies, encodings and metric phases", () => {
    // Read from the components' own lists: a value added there with no word
    // in the dictionary fails here, with no second list to keep in step.
    expect(CHANNELS.length).toBeGreaterThan(0);
    for (const { value: c } of CHANNELS) {
      expect(has(`widgets.noise.channels.${c}.label`)).toBe(true);
      expect(has(`widgets.noise.channels.${c}.param`)).toBe(true);
    }
    expect(TOPOLOGIES.length).toBeGreaterThan(0);
    for (const topo of TOPOLOGIES) {
      expect(translateEn(`widgets.topology.names.${topo}`)).toBe(topo);
      expect(has(`widgets.topology.names.${topo}`)).toBe(true);
    }
    expect(ENCODINGS.length).toBeGreaterThan(0);
    for (const e of ENCODINGS) expect(has(`widgets.encoding.labels.${e}`)).toBe(true);
    expect(METRIC_PHASES.length).toBeGreaterThan(0);
    for (const p of METRIC_PHASES) expect(has(`widgets.metrics.phase.${p}`)).toBe(true);
    expect(MAPS.length).toBeGreaterThan(0);
    for (const m of MAPS) expect(has(`widgets.kernel.lesson.${m}`)).toBe(true);
  });

  it("the playground's palette groups and presets", () => {
    for (const row of PALETTE) {
      expect(translateEn(`widgets.playground.groups.${row.group}`)).toBe(row.group);
      expect(has(`widgets.playground.groups.${row.group}`)).toBe(true);
    }
    for (const p of PRESETS) {
      expect(translateEn(`widgets.playground.presets.${p.name}`)).toBe(p.name);
      expect(has(`widgets.playground.presets.${p.name}`)).toBe(true);
    }
  });
});

describe("one Spanish word for one thing", () => {
  // The rest of the Spanish site, and the lessons, say "costo" and
  // "monitoreo" (the target is es-MX). A card on /review once carried
  // "Estimación de costo" above the widget's own "Estimación de coste".
  const spanish = flattenKeys(es).map((key) => [key, translate("es", key, undefined, 2)] as const);

  it("has a dictionary to read", () => {
    expect(spanish.length).toBeGreaterThan(1000);
    expect(spanish.some(([, text]) => /\bcostos?\b/.test(text))).toBe(true);
  });

  it.each([
    ["coste(s)", /\bcostes?\b/i],
    ["monitorización", /monitorizaci[oó]n/i],
  ])("never says %s", (_word, pattern) => {
    expect(spanish.filter(([, text]) => pattern.test(text)).map(([key]) => key)).toEqual([]);
  });

  it("heads a cost card and its widget with the same words", () => {
    expect(tEs("widgets.costEstimate.eyebrow")).toBe(tEs("review.kindLabels.cost"));
  });
});

describe("the circuit parser words a syntax slip for the reader", () => {
  it("defaults to English, unchanged", () => {
    expect(parseProgram("H").error).toBe("H needs a target qubit, as in H 0");
    expect(parseProgram("CNOT 0").error).toBe(
      "CNOT needs a control and a target qubit, as in CNOT 0 1 (control 0, target 1)",
    );
    expect(parseProgram("H 0 1").error).toBe('H: unexpected extra token "1" — one instruction per line');
    expect(parseProgram("RY 0 abc").error).toBe('RY: bad angle "abc"');
    expect(parseProgram("H 9").error).toBe("circuit lab supports up to 4 qubits");
  });

  it("follows the translator it is handed", () => {
    expect(parseProgram("H", tEs).error).toBe("H necesita un cúbit objetivo, como en H 0");
    expect(parseProgram("CX 0", tEs).error).toBe(
      "CX necesita un cúbit de control y uno objetivo, como en CX 0 1 (control 0, objetivo 1)",
    );
    expect(parseProgram("RY 0", tEs).error).toBe(
      "RY necesita un cúbit objetivo y un ángulo en radianes, como en RY 0 1.57",
    );
    expect(parseProgram("FOO 0", tEs).error).toBe(
      'puerta desconocida "FOO". Las puertas disponibles son I, X, Y, Z, H, S, T, RX, RY, RZ, CNOT',
    );
  });

  it("parses a valid circuit the same in either language", () => {
    expect(parseProgram("H 0\nCNOT 0 1", tEs)).toEqual(parseProgram("H 0\nCNOT 0 1"));
  });
});

describe("the graders word a verdict for the reader", () => {
  const spec: ChallengeSpec = {
    id: "bell",
    prompt: "p",
    starter: "",
    target: { program: "H 0\nCNOT 0 1" },
    allowedGates: ["H", "CNOT"],
  } as ChallengeSpec;

  it("gradeTs: English by default, Spanish when asked, same status either way", () => {
    expect(gradeTs("H 0\nCNOT 0 1", spec).message).toBe("Correct — your circuit prepares the target state.");
    expect(gradeTs("H 0\nCNOT 0 1", spec, tEs)).toMatchObject({
      status: "solved",
      message: "Correcto: tu circuito prepara el estado objetivo.",
    });
    expect(gradeTs("H 0", spec).message).toBe(
      "Not quite — the resulting state doesn't match the target yet.",
    );
    expect(gradeTs("H 0", spec, tEs)).toMatchObject({
      status: "wrong",
      message: "No del todo: el estado que resulta aún no coincide con el objetivo.",
    });
    expect(gradeTs("X 0", spec).message).toBe(
      "The X gate isn't allowed for this challenge — try [H, CNOT].",
    );
    expect(gradeTs("X 0", spec, tEs).message).toBe(
      "La puerta X no está permitida en este reto. Prueba con [H, CNOT].",
    );
    expect(gradeTs("H", spec, tEs).message).toBe("Tu circuito: H necesita un cúbit objetivo, como en H 0");
  });

  it("a lesson's own hint is shown as written, in either language", () => {
    const hinted = { ...spec, hint: "Empieza con una Hadamard." } as ChallengeSpec;
    expect(gradeTs("X 0", { ...hinted, allowedGates: undefined }, tEs).message).toBe("Empieza con una Hadamard.");
  });

  it("gradeDebug: the unchanged-bug line and the verdicts", () => {
    const debug = {
      id: "d",
      prompt: "p",
      broken: { program: "H 0\nCNOT 1 0" },
      target: { program: "H 0\nCNOT 0 1" },
    } as DebugCircuitSpec;
    const truth = debugTruth(debug);
    expect(truth.error).toBeUndefined();
    expect(gradeDebug("H 0\nCNOT 1 0", debug, truth).message).toBe(
      "You haven't changed the bug yet — the circuit still prepares the same wrong state it started with.",
    );
    expect(gradeDebug("H 0\nCNOT 1 0", debug, truth, tEs)).toMatchObject({
      status: "wrong",
      reason: "unchanged",
      message: "Aún no has cambiado el error: el circuito sigue preparando el mismo estado incorrecto del principio.",
    });
    expect(gradeDebug("H 0\nCNOT 0 1", debug, truth, tEs).message).toBe(
      "Correcto: tu corrección prepara el estado objetivo.",
    );
    expect(gradeDebug("H 0\nCNOT 0 1", debug, truth).message).toBe(
      "Correct — your fix prepares the target state.",
    );
    expect(gradeDebug("X 0", debug, truth, tEs).message).toBe(
      "Tu cambio modificó el estado, pero aún no coincide con el objetivo.",
    );
  });
});

describe("the answer /review shows behind Stuck?", () => {
  // Stored with the card when a widget mounts, so it is worded then.
  it("is English by default and Spanish when asked", () => {
    expect(challengeReviewAnswer("H 0\nCNOT 0 1")).toBe("One correct circuit: `H 0; CNOT 0 1`");
    expect(challengeReviewAnswer("H 0\nCNOT 0 1", tEs)).toBe("Un circuito correcto: `H 0; CNOT 0 1`");
    expect(challengeReviewAnswer("")).toBe("See the lesson for the target circuit.");
    expect(challengeReviewAnswer("", tEs)).toBe("Consulta la lección para ver el circuito objetivo.");
    const plus = [
      [Math.SQRT1_2, 0],
      [Math.SQRT1_2, 0],
    ] as [number, number][];
    expect(blochTargetReviewAnswer(plus)).toMatch(/^Target state: /);
    expect(blochTargetReviewAnswer(plus, tEs)).toBe(
      blochTargetReviewAnswer(plus).replace("Target state:", "Estado objetivo:"),
    );
  });
});

describe("the Python runtime's notices", () => {
  it("come back unchanged in English: the dictionary holds the runtime's own sentences", () => {
    for (const notice of [
      PY_BOOT_NOTICE,
      PY_BOOT_SLOW_NOTICE,
      PY_RUNNING_NOTICE,
      PY_RUNNING_SLOW_NOTICE,
      RESET_MESSAGE,
      CRASH_MESSAGE,
      timeoutMessage(1_000),
      timeoutMessage(20_000),
      `${PY_BOOT_FAILURE_PREFIX}network error`,
      BOOT_UNREACHABLE_MESSAGE,
      `${PY_BOOT_FAILURE_PREFIX}${BOOT_UNREACHABLE_MESSAGE}`,
    ]) {
      expect(runtimeNotice(translateEn, notice)).toBe(notice);
    }
    expect(Object.keys(RUNTIME_NOTICE_KEYS)).toHaveLength(7);
  });

  it("are Spanish for a Spanish reader", () => {
    expect(runtimeNotice(tEs, PY_BOOT_NOTICE)).toBe("Iniciando Python (la primera vez tarda unos segundos)…");
    expect(runtimeNotice(tEs, timeoutMessage(1_000))).toMatch(/^La ejecución se detuvo tras 1 segundo,/);
    expect(runtimeNotice(tEs, timeoutMessage(20_000))).toMatch(/^La ejecución se detuvo tras 20 segundos,/);
    expect(runtimeNotice(tEs, `${PY_BOOT_FAILURE_PREFIX}network error`)).toBe(
      "No se pudo iniciar Python: network error",
    );
    expect(runtimeNotice(tEs, `${PY_BOOT_FAILURE_PREFIX}${BOOT_UNREACHABLE_MESSAGE}`)).toBe(
      "No se pudo iniciar Python: no se pudo cargar el entorno de Python desde este sitio ni desde la CDN. Puede que un bloqueo de red, un proxy o un bloqueador de anuncios lo impida. Revisa tu conexión y recarga.",
    );
    for (const notice of Object.keys(RUNTIME_NOTICE_KEYS)) {
      expect(runtimeNotice(tEs, notice)).not.toBe(notice);
    }
  });

  it("reads a message that names a member of every object as a message", () => {
    // The lookup table is a plain object. "constructor" must not come back
    // as Object's constructor and be handed to t() as a key.
    for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      expect(runtimeNotice(tEs, name)).toBe(name);
      expect(runtimeNotice(tEs, `${PY_BOOT_FAILURE_PREFIX}${name}`)).toBe(`No se pudo iniciar Python: ${name}`);
    }
  });

  it("leave a Python traceback, which is the learner's own, alone", () => {
    const traceback = "Traceback (most recent call last):\nNameError: name 'y' is not defined";
    expect(runtimeNotice(tEs, traceback)).toBe(traceback);
  });
});

describe("the small formatters", () => {
  it("screen-reader units", () => {
    expect(percentSR(12.5)).toBe("12.5 percent");
    expect(percentSR(12.5, 1, tEs)).toBe("12.5 por ciento");
    expect(hartreeSR(-1.1373)).toBe("-1.1373 hartree");
    expect(angstromSR(0.74, 2, tEs)).toBe("0.74 ángstrom");
    expect(blochVectorSR({ x: 0, y: 0, z: 1 })).toBe("Bloch vector x 0.00, y 0.00, z 1.00");
    expect(blochVectorSR({ x: 0, y: 0, z: 1 }, tEs)).toBe("Vector de Bloch x 0.00, y 0.00, z 1.00");
  });

  it("a device's rate", () => {
    expect(costLabel("LocalSimulator")).toBe("Free");
    expect(costLabel("LocalSimulator", tEs)).toBe("Gratis");
    expect(costLabel("IonQ")).toBe("$0.30/task + $0.08/shot");
    expect(costLabel("IonQ", tEs)).toBe("$0.30/tarea + $0.08/disparo");
    expect(costLabel("SV1", tEs)).toBe(costLabel("SV1"));
  });

  it("a refused save", () => {
    expect(saveCircuit({ name: "", src: "H 0" })).toEqual({ ok: false, error: "give the circuit a name" });
    expect(saveCircuit({ name: "", src: "H 0" }, 0, tEs)).toEqual({
      ok: false,
      error: "ponle un nombre al circuito",
    });
    expect(saveCircuit({ name: "a", src: " " }, 0, tEs)).toEqual({ ok: false, error: "el circuito está vacío" });
  });
});

describe("rich(): a translated sentence with elements in it", () => {
  it("puts each node where the language puts its slot", () => {
    const { container } = render(
      <p>{rich("Enough for {{n}} more shots, at {{price}}.", { n: <b>12</b>, price: <i>$1</i> })}</p>,
    );
    expect(container.innerHTML).toBe("<p>Enough for <b>12</b> more shots, at <i>$1</i>.</p>");
  });

  it("repeats a node that the sentence names twice, and leaves an unknown slot visible", () => {
    const { container } = render(<p>{rich("{{v}} and {{v}} but {{w}}", { v: <b>1</b> })}</p>);
    expect(container.innerHTML).toBe("<p><b>1</b> and <b>1</b> but {{w}}</p>");
  });

  it("takes a sentence t() has already filled the text slots of", () => {
    const filled = translate("es", "widgets.expect.storyBody", { observable: "Z0", label: "⟨Z0⟩" });
    expect(filled).toContain("Una medición de Z0");
    expect(filled).toContain("{{value}}");
    const { container } = render(<p>{rich(filled, { value: <b>0.50</b>, pPlus: <b>0.75</b> })}</p>);
    expect(container.textContent).toContain("nunca 0.50. Da +1 con probabilidad (1 + ⟨Z0⟩)/2 = 0.75,");
    expect(container.textContent).not.toContain("{{");
  });
});

describe("useLocale with no provider", () => {
  it("hands back one translator for the life of the page", () => {
    // A fresh function per render made a memo keyed on `t` recompute every
    // time, and the playground's derived state looped on it.
    const { result, rerender } = renderHook(() => useLocale());
    const first = result.current.t;
    rerender();
    expect(result.current.t).toBe(first);
    expect(first("widgets.common.check")).toBe("Check");
  });
});
