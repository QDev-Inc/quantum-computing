import { parseChallenge, hintTiers, firstHint } from "@/lib/challenge-schema";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";
import { gradeTs } from "@/lib/challenge-grade";
import { debugTruth, gradeDebug } from "@/lib/debug-circuit-grade";
import { validateRep } from "@/lib/rep-schema";
import { cAbs2 } from "@/components/quantum/math";

const base = {
  id: "tiers-1",
  prompt: "Prepare the Bell state.",
  qubits: 2,
  target: { program: "H 0\nCNOT 0 1" },
  starter: "H 0",
};
const challenge = (extra: Record<string, unknown>) => parseChallenge(JSON.stringify({ ...base, ...extra }));

describe("hint tiers on a challenge", () => {
  it("reads [nudge, recipe]", () => {
    const { spec, error } = challenge({ hints: ["Look at the bars.", "H then CNOT."] });
    expect(error).toBeUndefined();
    expect(hintTiers(spec!)).toEqual({ nudge: "Look at the bars.", recipe: "H then CNOT." });
    expect(firstHint(spec!)).toBe("Look at the bars.");
  });

  it("keeps a single hint as the recipe, shown first", () => {
    const { spec } = challenge({ hint: "H then CNOT." });
    expect(hintTiers(spec!)).toEqual({ nudge: undefined, recipe: "H then CNOT." });
    expect(firstHint(spec!)).toBe("H then CNOT.");
  });

  it("treats a one-entry hints list like a single hint", () => {
    const { spec } = challenge({ hints: ["H then CNOT."] });
    expect(hintTiers(spec!)).toEqual({ nudge: undefined, recipe: "H then CNOT." });
  });

  it("has no tier when no hint is written", () => {
    const { spec } = challenge({});
    expect(hintTiers(spec!)).toEqual({ nudge: undefined, recipe: undefined });
    expect(firstHint(spec!)).toBeUndefined();
  });

  it.each([
    ["both hint and hints", { hint: "a", hints: ["b", "c"] }],
    ["an empty list", { hints: [] }],
    ["three entries", { hints: ["a", "b", "c"] }],
    ["an empty string", { hints: ["a", " "] }],
    ["a non-string entry", { hints: ["a", 2] }],
    ["a bare string", { hints: "a" }],
  ])("refuses %s", (_name, extra) => {
    expect(challenge(extra).error).toMatch(/hint/);
  });

  it("a debug fence takes the same field", () => {
    const { spec, error } = parseDebugCircuit(
      JSON.stringify({
        id: "tiers-d",
        prompt: "Fix it.",
        broken: { program: "H 0\nCNOT 1 0" },
        target: { program: "H 0\nCNOT 0 1" },
        hints: ["Which qubit is read?", "Swap the CNOT's qubits."],
      })
    );
    expect(error).toBeUndefined();
    expect(hintTiers(spec!)).toEqual({ nudge: "Which qubit is read?", recipe: "Swap the CNOT's qubits." });
    expect(
      parseDebugCircuit(
        JSON.stringify({
          id: "tiers-d",
          prompt: "Fix it.",
          broken: { program: "H 0\nCNOT 1 0" },
          target: { program: "H 0\nCNOT 0 1" },
          hints: [],
        })
      ).error
    ).toMatch(/hints/);
  });

  it("a contributed Rep may carry hints", () => {
    const rep = validateRep(
      JSON.stringify({ kind: "challenge", ...base, hints: ["Look at the bars.", "H then CNOT."] })
    );
    expect(rep.error).toBeUndefined();
  });
});

describe("what a miss returns", () => {
  it("a challenge miss carries the nudge and both states at one width", () => {
    const { spec } = challenge({ hints: ["Look at the bars.", "H then CNOT."] });
    const r = gradeTs("H 0\nCNOT 1 0", spec!);
    expect(r.status).toBe("wrong");
    expect(r.message).toBe("Look at the bars.");
    expect(r.states!.n).toBe(2);
    expect(r.states!.learner).toHaveLength(4);
    expect(r.states!.target).toHaveLength(4);
    // The target is the Bell state: half the weight on each of two rows.
    expect(r.states!.target.map(cAbs2).filter((p) => p > 0.4)).toHaveLength(2);
    // Two different misses are told apart by their states, as the words were not.
    const other = gradeTs("X 0\nCNOT 0 1", spec!);
    expect(other.message).toBe(r.message);
    expect(other.states!.learner.map(cAbs2)).not.toEqual(r.states!.learner.map(cAbs2));
  });

  it("a solve and an ungraded Check carry no states", () => {
    const { spec } = challenge({});
    expect(gradeTs("H 0\nCNOT 0 1", spec!).states).toBeUndefined();
    expect(gradeTs("", spec!).states).toBeUndefined();
    expect(gradeTs("nope 0", spec!).states).toBeUndefined();
  });

  it("a debug miss on the unchanged bug is marked, and spends no hint", () => {
    const { spec } = parseDebugCircuit(
      JSON.stringify({
        id: "tiers-d2",
        prompt: "Fix it.",
        qubits: 2,
        broken: { program: "H 0\nCNOT 1 0" },
        target: { program: "H 0\nCNOT 0 1" },
        hints: ["Which qubit is read?", "Swap the CNOT's qubits."],
      })
    );
    const truth = debugTruth(spec!);
    const unchanged = gradeDebug("H 0\nCNOT 1 0", spec!, truth);
    expect(unchanged.reason).toBe("unchanged");
    expect(unchanged.message).not.toMatch(/Which qubit/);
    expect(unchanged.states!.learner).toHaveLength(4);

    const changed = gradeDebug("X 0\nCNOT 0 1", spec!, truth);
    expect(changed.reason).toBeUndefined();
    expect(changed.message).toBe("Which qubit is read?");
    expect(changed.states!.target).toHaveLength(4);
  });
});
