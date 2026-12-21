/**
 * Every challenge and debug reference is published three ways: the
 * playground program, the same circuit as qcsim Python, and its amplitudes.
 * The three must describe one state, at the width the site grades at.
 */
import { qcsimPython, QCSIM_IMPORT } from "@/lib/agent/qcsim-python";
import { curriculumAnswers } from "@/lib/agent/curriculum";
import { parseProgram, opsFor } from "@/components/quantum/qsim-dsl";
import { simulate } from "@/components/quantum/math";

/** qcsim calls back to the playground's language, one instruction per call. */
function pythonToProgram(python: string): string {
  const line = python.split("\n").find((l) => l.startsWith("circuit = Circuit()"))!;
  const calls = [...line.slice("circuit = Circuit()".length).matchAll(/\.(\w+)\(([^)]*)\)/g)];
  expect(calls.map((m) => m[0]).join("")).toBe(line.slice("circuit = Circuit()".length));
  return calls.map(([, name, args]) => `${name.toUpperCase()} ${args.split(",").map((a) => a.trim()).join(" ")}`).join("\n");
}

const amps = (program: string, n: number) =>
  simulate(opsFor(parseProgram(program), 0), n).map(([re, im]) => [re, im]);

it("writes the import first, then the Braket-style circuit", () => {
  const py = qcsimPython("H 0\nCNOT 0 1");
  expect(py.split("\n")[0]).toBe(QCSIM_IMPORT);
  expect(py).toContain("from braket.circuits import Circuit");
  expect(py).toMatch(/^circuit = Circuit\(\)\.h\(0\)\.cnot\(0, 1\)$/m);
});

it("pads a qubit no gate touches with an identity, so the state has the graded width", () => {
  expect(qcsimPython("X 1", 3)).toMatch(/\.x\(1\)\.i\(0\)\.i\(2\)$/m);
  expect(qcsimPython("qubits 2\nH 0")).toMatch(/\.h\(0\)\.i\(1\)$/m);
});

it("writes a rotation's angle as a number", () => {
  expect(qcsimPython("RY 0 1.5708")).toMatch(/\.ry\(0, 1\.5708\)/);
  expect(() => qcsimPython("RY 0 theta")).toThrow(/slider/);
});

it("refuses a program that does not parse", () => {
  expect(() => qcsimPython("FOO 0")).toThrow(/qcsimPython/);
});

describe.each(["en", "es"] as const)("published references (%s)", (locale) => {
  it("describe one state: program, Python and amplitudes agree", async () => {
    const { answers } = await curriculumAnswers(locale);
    let checked = 0;
    for (const [id, a] of Object.entries(answers)) {
      const ref = a.reference as { program?: string; python?: string; qubits?: number; amplitudes?: number[][] };
      if (typeof ref !== "object" || typeof ref.python !== "string") continue;
      const n = ref.qubits!;
      const fromProgram = amps(ref.program!, n);
      const fromPython = amps(pythonToProgram(ref.python), n);
      expect([id, ref.amplitudes!.length]).toEqual([id, 2 ** n]);
      fromProgram.forEach(([re, im], i) => {
        expect(Math.abs(re - fromPython[i][0]) + Math.abs(im - fromPython[i][1])).toBeLessThan(1e-9);
        expect(Math.abs(re - ref.amplitudes![i][0]) + Math.abs(im - ref.amplitudes![i][1])).toBeLessThan(1e-9);
      });
      checked += 1;
    }
    expect(checked).toBeGreaterThan(20);
  });
});
