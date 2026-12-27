/**
 * curriculum.json and curriculum-answers.json, in both languages: valid
 * against their committed schemas, the same checks the site counts, no answer
 * in the question layer, and every reference answer graded correct by the
 * site's own grader (and every starter or broken program not).
 */
import Ajv2020 from "ajv/dist/2020";
import { curriculum, curriculumAnswers, outlineChapters, type Curriculum, type CurriculumAnswers } from "@/lib/agent/curriculum";
import { SCHEMAS } from "@/lib/agent/schemas";
import { sectionCheckIds } from "@/lib/check-map";
import { getManifestSection } from "@/lib/manifest";
import { getSections } from "@/lib/sections";
import { getContent } from "@/lib/content";
import { guideFences } from "@/lib/agent/guide-fences";
import { isCheckFence, fenceCardIds } from "@/lib/lesson-checks";
import { parseChallenge } from "@/lib/challenge-schema";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";
import { parsePredict } from "@/lib/predict-schema";
import { parseExpectation } from "@/lib/expectation-schema";
import { parseBlochTarget } from "@/lib/bloch-target-schema";
import { parseCostEstimate } from "@/lib/cost-estimate-schema";
import { parseQuiz } from "@/lib/quiz-schema";
import { parseCard } from "@/lib/card-schema";
import { fromCard, fromQuiz } from "@/lib/marked-question";
import { mark } from "@/lib/answer-check";
import { gradeTs } from "@/lib/challenge-grade";
import { debugTruth, gradeDebug } from "@/lib/debug-circuit-grade";
import { gradePrediction, predictionTruth } from "@/lib/predict-grade";
import { expectationTruth, gradeExpectation } from "@/lib/expectation-grade";
import { blochTargetTruth, gradeBlochTarget, clampToleranceDeg } from "@/lib/bloch-target-grade";
import { costEstimateTruth, gradeCostEstimate } from "@/lib/cost-estimate-grade";
import { basisLabel, singleQubitState } from "@/components/quantum/math";

const LOCALES = ["en", "es"] as const;
const data: Record<string, { c: Curriculum; a: CurriculumAnswers }> = {};

beforeAll(async () => {
  for (const l of LOCALES) data[l] = { c: await curriculum(l, outlineChapters), a: await curriculumAnswers(l) };
});

function validator(name: "curriculum" | "answers") {
  const ajv = new Ajv2020({ strict: true, allErrors: true });
  ajv.addFormat("uri", (s: string) => /^https:\/\/\S+$/.test(s));
  ajv.addFormat("date-time", true);
  return ajv.compile(SCHEMAS[name]());
}

type Section = { slug: string; checks: Array<{ id: string; code?: Array<{ text: string }> }>; notebooks: Array<{ file: string }> };

describe.each(LOCALES)("curriculum (%s)", (locale) => {
  it("is valid against curriculum.v1.schema.json", () => {
    const validate = validator("curriculum");
    const ok = validate(data[locale].c);
    expect(validate.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it("the answers are valid against curriculum-answers.v1.schema.json", () => {
    const validate = validator("answers");
    const ok = validate(data[locale].a);
    expect(validate.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it("carries every section, with the checks the site counts, in order", () => {
    const sections = data[locale].c.sections as Section[];
    expect(sections.map((s) => s.slug)).toEqual(getSections().map((s) => s.slug));
    for (const s of sections) expect(s.checks.map((c) => c.id)).toEqual(sectionCheckIds(s.slug));
  });

  it("lists each section's notebooks as the manifest does", () => {
    for (const s of data[locale].c.sections as Section[]) {
      expect(s.notebooks.map((n) => n.file)).toEqual(getManifestSection(s.slug)!.notebooks.map((n) => n.filename));
    }
  });

  it("holds no answer in the question layer", () => {
    const banned = new Set(["target", "a", "answer", "back", "reference"]);
    const found: string[] = [];
    const walk = (v: unknown, at: string) => {
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}[${i}]`));
      else if (v && typeof v === "object") {
        for (const [k, x] of Object.entries(v)) {
          if (banned.has(k)) found.push(`${at}.${k}`);
          walk(x, `${at}.${k}`);
        }
      }
    };
    walk(data[locale].c, "$");
    expect(found).toEqual([]);
  });

  it("no starter or broken program is the reference program", () => {
    const checks = (data[locale].c.sections as Section[]).flatMap((s) => s.checks);
    for (const [id, a] of Object.entries(data[locale].a.answers)) {
      if (typeof a.reference !== "object" || typeof a.reference.program !== "string") continue;
      const program = a.reference.program.trim();
      for (const code of checks.find((c) => c.id === id)?.code ?? []) {
        expect([id, code.text.trim()]).not.toEqual([id, program]);
      }
    }
  });

  it("writes every grading sentence in the file's language, and states the bit order", () => {
    const checks = (data[locale].c.sections as Array<{ checks: Array<{ id: string; grading: { method: string; params: Record<string, unknown> } }> }>).flatMap((s) => s.checks);
    const sentences = checks.flatMap((c) =>
      Object.entries(c.grading.params).filter(([k, v]) => typeof v === "string" && !["mode", "binds", "state", "setup"].includes(k)).map(([, v]) => v as string),
    );
    expect(sentences.length).toBeGreaterThan(50);
    expect(sentences.filter((v) => /^agent\./.test(v))).toEqual([]);
    const other = LOCALES.find((l) => l !== locale)!;
    const otherSentences = new Set(
      (data[other].c.sections as Array<{ checks: Array<{ grading: { params: Record<string, unknown> } }> }>).flatMap((s) =>
        s.checks.flatMap((c) => Object.values(c.grading.params).filter((v): v is string => typeof v === "string")),
      ),
    );
    // No prose sentence is shared verbatim between the two languages.
    expect(sentences.filter((v) => v.includes(" ") && otherSentences.has(v))).toEqual([]);
    for (const c of checks) {
      if (c.grading.method === "state-vector" || "comparison" in c.grading.params) {
        expect([c.id, typeof c.grading.params.bitOrder]).toEqual([c.id, "string"]);
      }
      if (c.grading.params.binds === "circuit") expect(c.grading.params.setup).toMatch(/^import qcsim\b/);
    }
  });

  it("names the simulator's first line and the page's language rule", () => {
    const c = data[locale].c as unknown as { site: { pageLanguage: string }; simulator: { usage: string; note: string } };
    expect(c.simulator.usage.split("\n")[0]).toMatch(/^import qcsim\b/);
    expect(c.simulator.note).toMatch(/qcsim/);
    expect(c.site.pageLanguage).toMatch(/Español/);
  });

  it("publishes an explanation, and why an answer is wrong, in the answers file only", () => {
    const answers = data[locale].a.answers as Record<
      string,
      { kind: string; explanation?: string; reference: { wrong?: Array<{ why: string }> } }
    >;
    const withExplanation = Object.values(answers).filter((a) => a.explanation);
    expect(withExplanation.length).toBeGreaterThan(5);
    const question = JSON.stringify(data[locale].c);
    for (const a of withExplanation) {
      expect(["predict", "expect", "quiz", "card"]).toContain(a.kind);
      for (const text of [a.explanation, ...(a.reference.wrong ?? []).map((w) => w.why)]) {
        expect([text, question.includes(JSON.stringify(text).slice(1, -1))]).toEqual([text, false]);
      }
    }
  });

  it("gives a marked question what it takes to answer it: its options or its fields, and how it is graded", () => {
    type Check = {
      id: string;
      kind: string;
      facts: string[];
      options?: string[];
      fields?: string[];
      review?: string;
      grading: { method: string; params: Record<string, unknown> };
    };
    const marked = (data[locale].c.sections as Array<{ checks: Check[] }>)
      .flatMap((s) => s.checks)
      .filter((c) => c.kind === "quiz" || c.kind === "card");
    expect(marked.length).toBeGreaterThan(50);
    for (const c of marked) {
      const { reference } = data[locale].a.answers[c.id] as {
        reference: { options?: string[]; numbers?: Array<{ field: string }> };
      };
      expect([c.id, c.facts[0]]).not.toEqual([c.id, undefined]);
      if (c.kind === "quiz") expect(c.review).toMatch(/\/learn\/[\w-]+#./);
      if (c.grading.method === "numeric-answer") {
        expect([c.id, c.fields]).toEqual([c.id, reference.numbers!.map((n) => n.field)]);
        expect([c.id, (c.grading.params.tolerances as number[]).length]).toEqual([c.id, c.fields!.length]);
      } else {
        expect([c.id, c.grading.method]).toEqual([c.id, "option-choice"]);
        expect(["one", "all"]).toContain(c.grading.params.select);
        if (c.grading.params.select === "one") expect(reference.options).toHaveLength(1);
        for (const right of reference.options!) expect(c.options).toContain(right);
      }
    }
  });

  it("has exactly one answer per check, and none for a check it does not carry", () => {
    const ids = (data[locale].c.sections as Section[]).flatMap((s) => s.checks.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(data[locale].a.answers).sort()).toEqual([...ids].sort());
  });
});

describe.each(LOCALES)("every reference answer grades correct (%s)", (locale) => {
  it("by the site's own graders", async () => {
    const answers = data[locale].a.answers;
    let graded = 0;
    for (const section of getSections()) {
      const content = (await getContent(section.slug))!;
      const guide = locale === "es" ? content.markdownEs : content.markdown;
      for (const f of guideFences(guide)) {
        if (!isCheckFence(f.lang)) continue;
        const [id] = fenceCardIds(f.lang, f.body);
        const ref = answers[id]?.reference as Record<string, unknown>;
        switch (f.lang) {
          case "qchallenge": {
            const spec = parseChallenge(f.body).spec!;
            if (spec.tier === "py") break; // graded by Pyodide; tests/solutions covers it
            expect([id, gradeTs(String(ref.program), spec).status]).toEqual([id, "solved"]);
            expect([id, gradeTs(spec.starter, spec).status]).not.toEqual([id, "solved"]);
            graded += 1;
            break;
          }
          case "qdebug": {
            const spec = parseDebugCircuit(f.body).spec!;
            const truth = debugTruth(spec);
            expect([id, gradeDebug(String(ref.program), spec, truth).status]).toEqual([id, "solved"]);
            expect([id, gradeDebug(spec.broken.program, spec, truth).status]).not.toEqual([id, "solved"]);
            graded += 1;
            break;
          }
          case "qpredict": {
            const spec = parsePredict(f.body).spec!;
            const truth = predictionTruth(spec).truth!;
            const idx = (ref.outcomes as string[]).map((k) =>
              truth.probs.findIndex((_, i) => `|${basisLabel(i, truth.n)}⟩` === k),
            );
            const pick = spec.mode === "nonzero-states" ? idx : idx[0];
            expect([id, gradePrediction(pick, truth, spec.mode)]).toEqual([id, true]);
            graded += 1;
            break;
          }
          case "qexpect": {
            const truth = expectationTruth(parseExpectation(f.body).spec!).truth!;
            const i = truth.options.findIndex((o) => o === ref.value);
            expect([id, gradeExpectation(i, truth)]).toEqual([id, true]);
            graded += 1;
            break;
          }
          case "qblochtarget": {
            const spec = parseBlochTarget(f.body).spec!;
            const truth = blochTargetTruth(spec).truth!;
            const deg = Math.PI / 180;
            const state = singleQubitState(Number(ref.thetaDeg) * deg, Number(ref.phiDeg) * deg);
            const g = gradeBlochTarget(state, truth.targetState, clampToleranceDeg(spec.toleranceDeg) * deg);
            expect([id, g.solved]).toEqual([id, true]);
            graded += 1;
            break;
          }
          case "qcostestimate": {
            const truth = costEstimateTruth(parseCostEstimate(f.body).spec!).truth!;
            const i = truth.options.findIndex((o) => o === ref.dollars);
            expect([id, gradeCostEstimate(i, truth)]).toEqual([id, true]);
            graded += 1;
            break;
          }
          case "quiz":
          case "qcard": {
            const questions =
              f.lang === "quiz" ? parseQuiz(f.body).questions.map(fromQuiz) : [fromCard(parseCard(f.body).spec!)];
            for (const { cardId, check } of questions) {
              const key = answers[cardId].reference as { options?: string[]; numbers?: Array<{ value: number }> };
              const attempt =
                check.type === "number"
                  ? { entries: key.numbers!.map((n) => String(n.value)) }
                  : { picks: key.options!.map((text) => check.options.findIndex((o) => o.text === text)) };
              expect([cardId, mark(check, attempt).correct]).toEqual([cardId, true]);
              graded += 1;
            }
            break;
          }
          default:
            throw new Error(`no grader here for ${f.lang}`);
        }
      }
    }
    expect(graded).toBeGreaterThan(70);
  });
});
