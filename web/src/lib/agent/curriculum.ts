/**
 * The curriculum as data, and the reference answers as a separate file.
 *
 * curriculum.json (and es/curriculum.json) carries every lesson, chapter,
 * notebook and glossary term, and every check as its question layer: prompt,
 * facts, starter or broken program, deterministic options, hints in tier
 * order, where to answer it, and how the site grades it. No answer is in it:
 * curriculum.test.ts fails on any key named target, a, answer, back or
 * reference.
 *
 * curriculum-answers.json carries the answers, for after a learner's attempt,
 * with the teaching order that says so. They are published openly because
 * they already ship in each lesson's page payload, in GUIDE.md and in
 * tests/solutions; withholding them protects nobody and stops an honest
 * agent from checking a learner's work. What matters for learning is that
 * the default path (the page, the markdown, this file) holds the question
 * only, and seeing the key takes a deliberate second fetch.
 *
 * Grading parameters are read from the graders, never retyped.
 */
import type { Locale } from "@/i18n/types";
import { agentT } from "@/lib/agent/agent-dict";
import { sectionTitle } from "@/i18n/section-title";
import { getSections } from "@/lib/sections";
import { getContent } from "@/lib/content";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { GLOSSARY, readableText, termSlug } from "@/lib/glossary";
import { GLOSSARY_ES, GLOSSARY_TERM_ES } from "@/lib/glossary-es";
import { fenceCardIds, isCheckFence } from "@/lib/lesson-checks";
import { buildLineSlugMap } from "@/lib/extract-headings";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import fs from "fs";
import path from "path";
import { parseChallenge } from "@/lib/challenge-schema";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";
import { parsePredict } from "@/lib/predict-schema";
import { parseExpectation } from "@/lib/expectation-schema";
import { parseBlochTarget } from "@/lib/bloch-target-schema";
import { parseCostEstimate } from "@/lib/cost-estimate-schema";
import { isAppliedTask, parseQuiz } from "@/lib/quiz-schema";
import { parseCard } from "@/lib/card-schema";
import { resolveTarget } from "@/lib/challenge-grade";
import { debugTruth } from "@/lib/debug-circuit-grade";
import { predictionTruth, ZERO_PROB_EPS, TIE_EPS } from "@/lib/predict-grade";
import { expectationTruth, EXPECTATION_DECIMALS } from "@/lib/expectation-grade";
import { blochTargetTruth, clampToleranceDeg } from "@/lib/bloch-target-grade";
import { costEstimateTruth } from "@/lib/cost-estimate-grade";
import { PRICING } from "@/components/quantum/cost";
import { STATE_TOLERANCE, basisLabel, blochVector, type Complex } from "@/components/quantum/math";
import { MAX_QUBITS } from "@/components/quantum/qsim-dsl";
import { diracString } from "@/components/quantum/state-readout";
import { fenceText, type FenceCode } from "./fence-text";
import { guideFences } from "./guide-fences";
import { QCSIM_IMPORT, qcsimPython } from "./qcsim-python";
import {
  AGENTS_PAGE_PATH,
  LLMS_TXT_PATH,
  SITE_JSON_PATH,
  abs,
  answersPath,
  glossaryTermMarkdownPath,
  glossaryTermPath,
  lessonMarkdownPath,
  lessonPath,
  notebookDownloadPath,
  notebookLabPath,
  notebookRawUrl,
  notebookSourceUrl,
  QCSIM_USAGE,
  pipInstallLine,
  qcsimApiUrl,
  wheelPath,
} from "./urls";

export interface ChapterInfo {
  /** The chapter heading's id on the page. */
  anchor: string;
  title: string;
  minutes: number;
  /** How many widgets the chapter holds. */
  interactive: number;
  /** Review-card ids, in order. */
  checks: string[];
}

/** Reads a guide's chapters as the page draws them (chapters.ts at build). */
export type ChapterReader = (markdown: string, sectionDir: string, locale: Locale) => Promise<ChapterInfo[]>;

/** How the site grades a check. One method per check kind; the enum the schema publishes. */
export const GRADING_METHODS = [
  "statevector-fidelity",
  "python-statevector",
  "basis-outcomes",
  "expectation-value",
  "bloch-angle",
  "cost-formula",
  "self-assessed-recall",
] as const;
export type GradingMethod = (typeof GRADING_METHODS)[number];

/** Check kind -> grading method. Every check kind must be here (widget-coverage.test.ts). */
export const METHOD_BY_KIND: Record<string, GradingMethod | ((source: string) => GradingMethod)> = {
  qchallenge: (source) => (parseChallenge(source).spec?.tier === "py" ? "python-statevector" : "statevector-fidelity"),
  qdebug: "statevector-fidelity",
  qpredict: "basis-outcomes",
  qexpect: "expectation-value",
  qblochtarget: "bloch-angle",
  qcostestimate: "cost-formula",
  quiz: "self-assessed-recall",
  qcard: "self-assessed-recall",
};

/** The kind name a check carries in the data: the fence token without its q. */
export const KIND_NAME: Record<string, string> = {
  qchallenge: "challenge",
  qdebug: "debug",
  qpredict: "predict",
  qexpect: "expect",
  qblochtarget: "bloch",
  qcostestimate: "cost",
  quiz: "quiz",
  qcard: "card",
};

export interface Grading {
  method: GradingMethod;
  params: Record<string, string | number | boolean | string[]>;
}

const RECALL_RATINGS = ["again", "hard", "good", "easy"];

/**
 * The grading method and its parameters for one check fence, read from the
 * graders. Parameter names, `method` and `mode` are fixed identifiers; every
 * value that is a sentence is in the file's language (`agent.grading.*`).
 */
export function gradingFor(lang: string, source: string, locale: Locale = "en"): Grading {
  const g = (key: string) => agentT(locale, `agent.grading.${key}`);
  const m = METHOD_BY_KIND[lang];
  const method = typeof m === "function" ? m(source) : m;
  const stateCompare = {
    tolerance: STATE_TOLERANCE,
    upToGlobalPhase: true,
    comparison: g("comparison"),
    bitOrder: g("bitOrder"),
    maxQubits: MAX_QUBITS,
  };
  switch (lang) {
    case "qchallenge": {
      const spec = parseChallenge(source).spec!;
      if (spec.tier === "py") {
        return {
          method,
          params: { ...stateCompare, binds: "circuit", state: "circuit.state_vector()", setup: QCSIM_IMPORT },
        };
      }
      return {
        method,
        params: {
          ...stateCompare,
          ...(spec.allowedGates?.length ? { allowedGates: spec.allowedGates } : {}),
          emptyCircuit: g("notGraded"),
        },
      };
    }
    case "qdebug": {
      const spec = parseDebugCircuit(source).spec!;
      return {
        method,
        params: {
          ...stateCompare,
          ...(spec.allowedGates?.length ? { allowedGates: spec.allowedGates } : {}),
          unchangedBrokenCircuit: g("notGraded"),
        },
      };
    }
    case "qpredict": {
      const spec = parsePredict(source).spec!;
      return {
        method,
        params: {
          mode: spec.mode,
          rule: g(spec.mode === "nonzero-states" ? "predictNonzero" : "predictTop"),
          zeroProbability: ZERO_PROB_EPS,
          tie: TIE_EPS,
          bitOrder: g("bitOrder"),
        },
      };
    }
    case "qexpect":
      return { method, params: { decimals: EXPECTATION_DECIMALS, rule: g("expect") } };
    case "qblochtarget": {
      const spec = parseBlochTarget(source).spec!;
      return {
        method,
        params: { toleranceDeg: clampToleranceDeg(spec.toleranceDeg), rule: g("bloch") },
      };
    }
    case "qcostestimate": {
      const spec = parseCostEstimate(source).spec!;
      const rates = PRICING[spec.provider] as { perTask: number; perShot: number };
      return {
        method,
        params: {
          provider: spec.provider,
          perTask: rates.perTask,
          perShot: rates.perShot,
          tasks: spec.tasks,
          shots: spec.shots,
          formula: g("costFormula"),
          rates: g("costRates"),
        },
      };
    }
    default: {
      const task = lang === "quiz" && parseQuiz(source).questions.some(isAppliedTask);
      return { method, params: { ratings: RECALL_RATINGS, rule: g(task ? "task" : "recall") } };
    }
  }
}

export interface CurriculumCheck {
  id: string;
  kind: string;
  anchor: string;
  url: string;
  /** The chapter (its heading id) the check sits in. */
  chapter: string;
  title: string;
  prompt?: string;
  facts?: string[];
  /** An applied task only: what a good answer does, for judging the learner's own. */
  rubric?: string[];
  code?: FenceCode[];
  options?: string[];
  hints: string[];
  /** Hints the page shows only after a wrong attempt, in tier order. */
  hintsAfterMiss?: string[];
  grading: Grading;
}

export interface ReferenceAnswer {
  kind: string;
  reference: Record<string, unknown> | string;
  explanation?: string;
  /** An applied task's full worked example: one good answer, not the only one. */
  example?: string;
}

const round = (x: number, places = 6) => Number(x.toFixed(places));
/** A state's amplitudes as [re, im] pairs, basis index order (qubit 0 the leftmost bit). 0 rather than -0. */
const amplitudes = (state: Complex[]): Array<[number, number]> =>
  state.map(([re, im]) => [round(re, 12) || 0, round(im, 12) || 0]);

/** The exact reference state of a challenge or debug, with the reference as qcsim Python. */
function stateReference(program: string, state: Complex[], n: number) {
  return {
    program,
    python: qcsimPython(program, n),
    state: diracString(state, n),
    qubits: n,
    amplitudes: amplitudes(state),
    oneOfMany: true,
  };
}

/** The reference answer for each card a check fence makes. */
export function answersFor(lang: string, source: string): Record<string, ReferenceAnswer> {
  const kind = KIND_NAME[lang];
  const [id] = fenceCardIds(lang, source);
  switch (lang) {
    case "qchallenge": {
      const spec = parseChallenge(source).spec!;
      const resolved = resolveTarget(spec, spec.qubits ?? 0);
      if ("error" in resolved) throw new Error(`answersFor: ${id}: ${resolved.error}`);
      return { [id]: { kind, reference: stateReference(spec.target.program, resolved.state, resolved.n) } };
    }
    case "qdebug": {
      const spec = parseDebugCircuit(source).spec!;
      const truth = debugTruth(spec);
      return { [id]: { kind, reference: stateReference(spec.target.program, truth.targetState, truth.n) } };
    }
    case "qpredict": {
      const spec = parsePredict(source).spec!;
      const truth = predictionTruth(spec).truth!;
      const picks = spec.mode === "nonzero-states" ? truth.nonzeroIndices : truth.topIndices;
      return {
        [id]: {
          kind,
          reference: {
            outcomes: picks.map((i) => `|${basisLabel(i, truth.n)}⟩`),
            probabilities: Object.fromEntries(
              truth.probs.map((p, i) => [`|${basisLabel(i, truth.n)}⟩`, round(p)] as const).filter(([, p]) => p > 0),
            ),
            ...(spec.mode === "top-outcome" && truth.topIndices.length > 1 ? { anyOf: true } : {}),
          },
          // The widget shows the fence's hint after the learner commits: it explains the answer.
          ...(spec.hint?.trim() ? { explanation: spec.hint } : {}),
        },
      };
    }
    case "qexpect": {
      const spec = parseExpectation(source).spec!;
      const truth = expectationTruth(spec).truth!;
      return {
        [id]: {
          kind,
          reference: { value: truth.value, pPlus: truth.pPlus },
          ...(spec.hint?.trim() ? { explanation: spec.hint } : {}),
        },
      };
    }
    case "qblochtarget": {
      const spec = parseBlochTarget(source).spec!;
      const target = blochTargetTruth(spec).truth!.targetState;
      const v = blochVector(target);
      const theta = Math.acos(Math.max(-1, Math.min(1, v.z)));
      let phi = Math.atan2(v.y, v.x);
      if (phi < 0) phi += 2 * Math.PI;
      if (Math.abs(Math.sin(theta)) < 1e-9) phi = 0;
      return {
        [id]: {
          kind,
          reference: {
            state: diracString(target, 1),
            thetaDeg: round((theta * 180) / Math.PI, 4),
            phiDeg: round((phi * 180) / Math.PI, 4),
          },
        },
      };
    }
    case "qcostestimate": {
      const spec = parseCostEstimate(source).spec!;
      const truth = costEstimateTruth(spec).truth!;
      return { [id]: { kind, reference: { dollars: truth.correct, taskFee: truth.taskFee, shotFee: truth.shotFee } } };
    }
    case "quiz":
      return Object.fromEntries(
        parseQuiz(source).questions.map((q) => [
          `quiz:${q.id}`,
          { kind, reference: q.a, ...(q.example ? { example: q.example } : {}) },
        ]),
      );
    case "qcard":
      return { [id]: { kind, reference: parseCard(source).spec!.answer } };
  }
  throw new Error(`answersFor: "${lang}" is not a check kind`);
}

function teachingOrder(locale: Locale): string[] {
  return [1, 2, 3, 4, 5].map((n) => agentT(locale, `agent.teaching.step${n}`));
}

/**
 * The structural reader the tests use: one chapter per `##`, read from the
 * markdown alone (the CommonJS test runtime cannot load the ESM pipeline).
 * The build uses chapters.ts, which reads the rendered page.
 */
export const outlineChapters: ChapterReader = async (markdown) => {
  const slugs = buildLineSlugMap(markdown);
  const fences = guideFences(markdown);
  const inFence = (i: number) => fences.some((f) => i > f.start && i < f.end);
  const starts: number[] = [];
  const chapters: ChapterInfo[] = [];
  markdown.split("\n").forEach((line, i) => {
    if (/^## /.test(line) && !inFence(i)) {
      starts.push(i);
      chapters.push({ anchor: slugs.get(i + 1) ?? "", title: line.slice(3).trim(), minutes: 1, interactive: 0, checks: [] });
    }
  });
  for (const f of fences) {
    let owner = -1;
    starts.forEach((line, k) => {
      if (line < f.start) owner = k;
    });
    if (owner < 0) continue;
    if (WIDGET_LANGS.has(f.lang)) chapters[owner].interactive += 1;
    chapters[owner].checks.push(...fenceCardIds(f.lang, f.body));
  }
  return chapters;
};

export interface Curriculum {
  version: 1;
  lang: Locale;
  site: { name: string; url: string; llmsTxt: string; siteJson: string; agentsPage: string; pageLanguage: string };
  simulator: { wheel: string; install: string; usage: string; note: string; api: string };
  answers: string;
  teachingOrder: string[];
  sections: Array<Record<string, unknown>>;
  glossary: Array<Record<string, unknown>>;
}

/** curriculum.json in one language. */
export async function curriculum(locale: Locale, readChapters: ChapterReader): Promise<Curriculum> {
  const t = (key: string) => agentT(locale, key);
  const sections = [];
  for (const section of getSections()) {
    const content = (await getContent(section.slug))!;
    const guide = locale === "es" ? content.markdownEs : content.markdown;
    const chapters = await readChapters(guide, section.dirName, locale);
    const chapterOf = (id: string) => chapters.find((c) => c.checks.includes(id))?.anchor ?? "";
    const url = abs(lessonPath(section.slug));
    const checks: CurriculumCheck[] = [];
    for (const f of guideFences(guide)) {
      if (!isCheckFence(f.lang)) continue;
      const ft = fenceText(f.lang, f.body, locale);
      const grading = gradingFor(f.lang, f.body, locale);
      const anchor = ft.anchor!;
      const common = { kind: KIND_NAME[f.lang], anchor, url: `${url}#${anchor}`, title: ft.title, grading };
      if (f.lang === "quiz") {
        for (const q of ft.questions ?? []) {
          checks.push({
            id: q.id,
            ...common,
            chapter: chapterOf(q.id),
            prompt: q.q,
            ...(ft.facts?.length ? { facts: ft.facts } : {}),
            ...(q.rubric ? { rubric: q.rubric } : {}),
            hints: q.hints,
          });
        }
        continue;
      }
      const id = ft.cardIds[0];
      checks.push({
        id,
        ...common,
        chapter: chapterOf(id),
        ...(ft.prompt ? { prompt: ft.prompt } : {}),
        ...(ft.facts?.length ? { facts: ft.facts } : {}),
        ...(ft.code?.length ? { code: ft.code } : {}),
        ...(ft.options?.length ? { options: ft.options } : {}),
        hints: ft.hints,
        ...(ft.hintsAfterMiss?.length ? { hintsAfterMiss: ft.hintsAfterMiss } : {}),
      });
    }
    sections.push({
      slug: section.slug,
      position: section.index + 1,
      title: sectionTitle(t, section.slug, section.title),
      url,
      markdownUrl: abs(lessonMarkdownPath(section.slug, locale)),
      minutes: chapters.reduce((n, c) => n + c.minutes, 0),
      chapters: chapters.map((c) => ({
        anchor: c.anchor,
        title: c.title,
        minutes: c.minutes,
        interactive: c.interactive,
        checks: c.checks,
      })),
      notebooks: content.notebooks.map((nb) => ({
        file: nb.filename,
        title: nb.title ?? nb.filename,
        browserRunnable: nb.browserRunnable,
        exercises: exercisesIn(section.dirName, nb.filename),
        lab: abs(notebookLabPath(section.dirName, nb.filename)),
        download: abs(notebookDownloadPath(section.dirName, nb.filename)),
        source: notebookSourceUrl(section.dirName, nb.filename),
        raw: notebookRawUrl(section.dirName, nb.filename),
      })),
      glossary: GLOSSARY.filter((g) => g.section === section.slug).map((g) => termSlug(g.term)),
      checks,
    });
  }
  return {
    version: 1,
    lang: locale,
    site: {
      name: SITE_NAME,
      url: SITE_URL,
      llmsTxt: abs(LLMS_TXT_PATH),
      siteJson: abs(SITE_JSON_PATH),
      agentsPage: abs(locale === "es" ? `/es${AGENTS_PAGE_PATH}` : AGENTS_PAGE_PATH),
      pageLanguage: t("agent.pageLanguage"),
    },
    simulator: {
      wheel: abs(wheelPath()),
      install: pipInstallLine(),
      usage: QCSIM_USAGE,
      note: t("agent.simulatorNote"),
      api: qcsimApiUrl(),
    },
    answers: abs(answersPath(locale)),
    teachingOrder: teachingOrder(locale),
    sections,
    glossary: GLOSSARY.map((g) => {
      const slug = termSlug(g.term);
      const tex = locale === "es" ? (GLOSSARY_ES[g.term] ?? g.definition) : g.definition;
      return {
        slug,
        term: locale === "es" ? (GLOSSARY_TERM_ES[g.term] ?? g.term) : g.term,
        url: abs(glossaryTermPath(slug, locale)),
        markdownUrl: abs(glossaryTermMarkdownPath(slug, locale)),
        section: g.section,
        definition: { tex, text: readableText(tex) },
      };
    }),
  };
}

/** How many exercises a notebook carries (`### Exercise N` prompt cells). */
function exercisesIn(dirName: string, file: string): number {
  try {
    const nb = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "..", dirName, "notebooks", file), "utf8")) as {
      cells: Array<{ cell_type: string; source: string | string[] }>;
    };
    return nb.cells.filter(
      (c) => c.cell_type === "markdown" && /^###\s+Exercise\s+\d+/m.test(Array.isArray(c.source) ? c.source.join("") : c.source),
    ).length;
  } catch {
    return 0;
  }
}

export interface CurriculumAnswers {
  version: 1;
  lang: Locale;
  use: "tutoring-and-verification";
  teachingOrder: string[];
  answers: Record<string, ReferenceAnswer>;
}

/** curriculum-answers.json in one language. */
export async function curriculumAnswers(locale: Locale): Promise<CurriculumAnswers> {
  const answers: Record<string, ReferenceAnswer> = {};
  for (const section of getSections()) {
    const content = (await getContent(section.slug))!;
    const guide = locale === "es" ? content.markdownEs : content.markdown;
    for (const f of guideFences(guide)) {
      if (isCheckFence(f.lang)) Object.assign(answers, answersFor(f.lang, f.body));
    }
  }
  return { version: 1, lang: locale, use: "tutoring-and-verification", teachingOrder: teachingOrder(locale), answers };
}

