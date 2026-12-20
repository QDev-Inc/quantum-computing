import {
  closerLook,
  diracString,
  formatAmplitude,
  statesReadAlike,
} from "@/components/quantum/state-readout";
import { simulate, type Complex } from "@/components/quantum/math";

describe("formatAmplitude", () => {
  it("renders a real amplitude to 2dp", () => {
    expect(formatAmplitude([0.7071, 0])).toBe("0.71");
  });
  it("snaps near-zero components to zero", () => {
    expect(formatAmplitude([1e-4, 1])).toBe("1.00i");
  });
  it("renders a full complex amplitude", () => {
    expect(formatAmplitude([0.5, -0.5])).toBe("(0.50-0.50i)");
  });
});

describe("diracString", () => {
  it("writes |0> for the ground state", () => {
    expect(diracString(simulate([], 1), 1)).toBe("1.00|0⟩");
  });
  it("never renders a phantom 0.00 term (filter agrees with the formatter)", () => {
    // A component below the display epsilon is filtered out, not shown as "0.00".
    const state: Complex[] = [
      [0.9999, 0],
      [0.004, 0],
    ];
    const s = diracString(state, 1);
    expect(s).not.toContain("0.00|");
    expect(s).toBe("1.00|0⟩");
  });
  it("writes the Bell state as a sum of |00> and |11>", () => {
    const bell = simulate(
      [
        { gate: "H", target: 0 },
        { gate: "CNOT", control: 0, target: 1 },
      ] as { gate: string; target: number; control?: number }[],
      2
    );
    const s = diracString(bell, 2);
    expect(s).toContain("|00⟩");
    expect(s).toContain("|11⟩");
    expect(s).not.toContain("|01⟩");
  });
  it("drops negligible amplitudes", () => {
    const onlyOne = simulate([{ gate: "X", target: 0 }], 1) as Complex[];
    expect(diracString(onlyOne, 1)).toBe("1.00|1⟩");
  });
});

describe("diracString sign-aware assembly", () => {
  it("renders a negative non-first term with a minus separator, not '+ -'", () => {
    // The core bug-3 regression: H then Z gives 0.71|0> - 0.71|1>.
    const state: Complex[] = [
      [0.7071, 0],
      [-0.7071, 0],
    ];
    expect(diracString(state, 1)).toBe("0.71|0⟩ - 0.71|1⟩");
  });
  it("keeps a bare leading minus on a negative first term", () => {
    const state: Complex[] = [
      [-0.7071, 0],
      [0.7071, 0],
    ];
    expect(diracString(state, 1)).toBe("-0.71|0⟩ + 0.71|1⟩");
  });
  it("uses a minus separator for a negative imaginary amplitude", () => {
    const state: Complex[] = [
      [0.7071, 0],
      [0, -0.7071],
    ];
    expect(diracString(state, 1)).toBe("0.71|0⟩ - 0.71i|1⟩");
  });
  it("keeps a compound amplitude paren-wrapped with a positive separator", () => {
    const state: Complex[] = [
      [0.7071, 0],
      [-0.5, 0.5],
    ];
    const s = diracString(state, 1);
    expect(s).toContain(" + (-0.50+0.50i)|");
    expect(s).not.toContain("+ -");
    expect(s).not.toContain("+  -");
  });
  it("never emits a '+ -' sequence for any signed superposition", () => {
    const state: Complex[] = [
      [0.5, 0],
      [-0.5, 0],
      [0, -0.5],
      [-0.5, 0],
    ];
    expect(diracString(state, 2)).not.toMatch(/\+\s+-/);
  });
});

describe("two states that print alike", () => {
  const ry = (theta: number): Complex[] => [
    [Math.cos(theta / 2), 0],
    [0, 0],
    [0, 0],
    [Math.sin(theta / 2), 0],
  ];

  it("statesReadAlike is true for a near-miss angle and false for a visible one", () => {
    expect(statesReadAlike(ry(2.094), ry(2.0944), 2)).toBe(true);
    expect(statesReadAlike(ry(2.0), ry(2.0944), 2)).toBe(false);
    expect(statesReadAlike(ry(2.094), ry(2.094).slice(0, 2), 2)).toBe(false);
  });

  it("is false when only a sign differs, which the state line shows", () => {
    const plus: Complex[] = [[Math.SQRT1_2, 0], [Math.SQRT1_2, 0]];
    const minus: Complex[] = [[Math.SQRT1_2, 0], [-Math.SQRT1_2, 0]];
    expect(statesReadAlike(plus, minus, 1)).toBe(false);
  });

  it("closerLook names the basis state that differs most, at the fewest decimals that differ", () => {
    const look = closerLook(ry(2.094), ry(2.0944), 2)!;
    expect(look.basis).toBe("|00⟩");
    expect(look.learner).not.toBe(look.target);
    expect(look.learner).toMatch(/^0\.500\d$/);
    expect(look.target).toMatch(/^0\.\d{4}$/);
    // One decimal fewer and the two would read the same.
    expect(look.learner.slice(0, -1)).toBe(look.target.slice(0, -1));
  });

  it("closerLook prints an imaginary part when there is one", () => {
    const a: Complex[] = [[1, 0], [0, 0.0001]];
    const b: Complex[] = [[1, 0], [0, 0.0003]];
    expect(closerLook(a, b, 1)).toEqual({
      basis: "|1⟩",
      learner: "0.0000 + 0.0001i",
      target: "0.0000 + 0.0003i",
    });
  });

  it("closerLook is null for identical states", () => {
    expect(closerLook(ry(1), ry(1), 2)).toBeNull();
  });
});
