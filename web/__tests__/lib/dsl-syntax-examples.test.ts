/**
 * The syntax line and placeholder under every DSL circuit editor (DslSyntaxNote
 * in widget-ui.tsx) show example gates. They teach the notation, so none of
 * them may solve a shipped challenge or fix a shipped qdebug when typed alone:
 * a reminder that doubled as the answer would undo the exercise. This reads
 * every GUIDE (both languages) and grades each example against each Rep.
 */

import { readdirSync, readFileSync, existsSync } from "fs";
import path from "path";
import { en } from "@/i18n/locales/en";
import { es } from "@/i18n/locales/es";
import { parseChallenge } from "@/lib/challenge-schema";
import { gradeTs } from "@/lib/challenge-grade";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";
import { debugTruth, gradeDebug } from "@/lib/debug-circuit-grade";
import { parseProgram } from "@/components/quantum/qsim-dsl";

const REPO = path.join(__dirname, "..", "..", "..");

function fences(kind: "qchallenge" | "qdebug"): string[] {
  const out: string[] = [];
  for (const dir of readdirSync(REPO)) {
    for (const name of ["GUIDE.md", "GUIDE.es.md"]) {
      const file = path.join(REPO, dir, name);
      if (!existsSync(file)) continue;
      const text = readFileSync(file, "utf8");
      const re = new RegExp("```" + kind + "\\n([\\s\\S]*?)```", "g");
      for (const m of text.matchAll(re)) out.push(m[1]);
    }
  }
  return out;
}

const reps = en.reps as Record<string, string>;
const repsEs = es.reps as Record<string, string>;

/** "… from 0: H 0 · X 1 · RY 0 1.57 · CNOT 0 1 (control, then target)" -> the gate lines. */
function examples(syntax: string, placeholder: string): string[] {
  const list = syntax
    .slice(syntax.indexOf(":") + 1)
    .replace(/\(.*\)/, "")
    .split("·")
    .map((x) => x.trim());
  const last = placeholder.trim().split(/\s+/).slice(-2).join(" ");
  return [...list, last];
}

const EXAMPLES = examples(reps.dslSyntax, reps.dslPlaceholder);

describe("DSL syntax examples", () => {
  it("every example is a valid one-gate program, identical in both languages", () => {
    expect(EXAMPLES).toEqual(["H 0", "X 1", "RY 0 1.57", "CNOT 0 1", "H 0"]);
    expect(examples(repsEs.dslSyntax, repsEs.dslPlaceholder)).toEqual(EXAMPLES);
    for (const ex of EXAMPLES) {
      const p = parseProgram(ex);
      expect(p.error).toBeUndefined();
      expect(p.gates).toHaveLength(1);
    }
  });

  const challenges = fences("qchallenge")
    .map((src) => parseChallenge(src).spec)
    .filter((spec) => spec !== undefined && spec.tier !== "py");

  it("finds the shipped DSL challenges", () => {
    expect(challenges.length).toBeGreaterThan(5);
  });

  it.each(EXAMPLES)("%s alone solves no shipped challenge", (ex) => {
    for (const spec of challenges) {
      expect([spec!.id, gradeTs(ex, spec!).status]).not.toEqual([spec!.id, "solved"]);
    }
  });

  const debugs = fences("qdebug")
    .map((src) => parseDebugCircuit(src).spec)
    .filter((spec) => spec !== undefined);

  it.each(EXAMPLES)("%s alone fixes no shipped qdebug", (ex) => {
    expect(debugs.length).toBeGreaterThan(3);
    for (const spec of debugs) {
      const status = gradeDebug(ex, spec!, debugTruth(spec!)).status;
      expect([spec!.id, status]).not.toEqual([spec!.id, "solved"]);
    }
  });
});
