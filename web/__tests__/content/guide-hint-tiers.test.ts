/**
 * The on-ramp lessons give every circuit challenge two hint tiers, in both
 * languages. A nudge says where to look. It must not hand over the gates, or
 * the first miss would give the answer away as the single hint used to.
 */
import { readFileSync } from "fs";
import path from "path";
import { hintTiers, parseChallenge } from "@/lib/challenge-schema";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";

const REPO_ROOT = path.join(__dirname, "../../..");
const GUIDES = ["00-prereqs/GUIDE.md", "00-prereqs/GUIDE.es.md", "01-foundations/GUIDE.md", "01-foundations/GUIDE.es.md"];

interface Fence {
  guide: string;
  token: "qchallenge" | "qdebug";
  body: string;
}

const fences: Fence[] = GUIDES.flatMap((guide) => {
  const text = readFileSync(path.join(REPO_ROOT, guide), "utf8");
  const out: Fence[] = [];
  const re = /^```(qchallenge|qdebug)\n([\s\S]*?)\n```/gm;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    out.push({ guide, token: m[1] as Fence["token"], body: m[2] });
  }
  return out;
});

it("finds the on-ramp challenges in both languages", () => {
  expect(fences).toHaveLength(14);
});

describe.each(fences.map((f) => [`${f.guide} ${JSON.parse(f.body).id}`, f] as const))("%s", (_name, f) => {
  const parsed = f.token === "qchallenge" ? parseChallenge(f.body) : parseDebugCircuit(f.body);

  it("parses with a nudge and a recipe", () => {
    expect(parsed.error).toBeUndefined();
    const { nudge, recipe } = hintTiers(parsed.spec!);
    expect(nudge).toBeTruthy();
    expect(recipe).toBeTruthy();
    expect(nudge).not.toBe(recipe);
  });

  it("its nudge names no gate", () => {
    const { nudge } = hintTiers(parsed.spec!);
    // Gate names as the DSL and the prose spell them. \b does not see a word
    // edge beside "⟩" or an accented letter, so the check is on whole tokens.
    const tokens = nudge!.split(/[^A-Za-z]+/);
    for (const gate of ["H", "X", "Y", "Z", "CNOT", "CX", "CZ", "Hadamard", "NOT"]) {
      expect(tokens.includes(gate) ? `nudge names ${gate}` : "").toBe("");
    }
  });
});

it("the Spanish guide carries the same challenges as the English one", () => {
  const ids = (guide: string) => fences.filter((f) => f.guide === guide).map((f) => JSON.parse(f.body).id);
  expect(ids("00-prereqs/GUIDE.es.md")).toEqual(ids("00-prereqs/GUIDE.md"));
  expect(ids("01-foundations/GUIDE.es.md")).toEqual(ids("01-foundations/GUIDE.md"));
});
