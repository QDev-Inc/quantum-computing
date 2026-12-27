/**
 * The curriculum as data, and the reference answers as a separate file.
 *
 * curriculum.json (and es/curriculum.json) carries every lesson, chapter,
 * notebook and glossary term, and every check as its question layer: prompt,
 * facts, starter or broken program, options in the order the page shows them,
 * the label of each number to give, hints in tier order, where to answer it, and how the site grades it. No answer is in it:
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
import { practiceIn } from "@/lib/lesson-outline";
import { fenceCardIds, isCheckFence } from "@/lib/lesson-checks";
import { buildLineSlugMap } from "@/lib/extract-headings";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import { parseChallenge } from "@/lib/challenge-schema";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";
import { parsePredict } from "@/lib/predict-schema";
import { parseExpectation } from "@/lib/expectation-schema";
import { parseBlochTarget } from "@/lib/bloch-target-schema";
import { parseCostEstimate } from "@/lib/cost-estimate-schema";
import type { AnswerCheck } from "@/lib/answer-check";
import { reviewHref } from "@/lib/marked-question";
import { parseQuiz, quizCardId } from "@/lib/quiz-schema";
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
  "option-choice",
  "numeric-answer",
] as const;
export type GradingMethod = (typeof GRADING_METHODS)[number];

const checkMethod = (check: AnswerCheck | undefined): GradingMethod =>
  check?.type === "number" ? "numeric-answer" : "option-choice";

/**
 * Check kind -> grading method. Every check kind must be here
 * (widget-coverage.test.ts). A quiz holds several questions, each with a
 * method of its own: this is its first one's.
 */
export const METHOD_BY_KIND: Record<string, GradingMethod | ((source: string) => GradingMethod)> = {
  qchallenge: (source) => (parseChallenge(source).spec?.tier === "py" ? "python-statevector" : "statevector-fidelity"),
  qdebug: "statevector-fidelity",
  qpredict: "basis-outcomes",
  qexpect: "expectation-value",
  qblochtarget: "bloch-angle",
  qcostestimate: "cost-formula",
  quiz: (source) => checkMethod(parseQuiz(source).questions[0]?.check),
  qcard: (source) => checkMethod(parseCard(source).spec?.check),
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
  params: Record<string, string | number | boolean | string[] | number[]>;
}

/** How a marked question is graded: how many options to pick, or how close each number has to be. */
export function gradingForCheck(check: AnswerCheck, locale: Locale): Grading {
  const g = (key: string) => agentT(locale, `agent.grading.${key}`);
  return {
    method: checkMethod(check),
    params:
      check.type === "number"
        ? { tolerances: check.fields.map((f) => f.tolerance), rule: g("number"), accepts: g("numberForms") }
        : { select: check.type === "multi" ? "all" : "one", rule: g(check.type === "multi" ? "multi" : "choice") },
  };
}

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
    case "quiz":
      return gradingForCheck(parseQuiz(source).questions[0].check, locale);
    case "qcard":
      return gradingForCheck(parseCard(source).spec!.check, locale);
  }
  throw new Error(`gradingFor: "${lang}" is not a check kind`);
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
  code?: FenceCode[];
  options?: string[];
  /** The label of each number to give, in order. */
  fields?: string[];
  /** The chapter that teaches a quiz question, which can be in another lesson. */
  review?: string;
  hints: string[];
  /** Hints the page shows only after a wrong attempt, in tier order. */
  hintsAfterMiss?: string[];
  grading: Grading;
}

export interface ReferenceAnswer {
  kind: string;
  reference: Record<string, unknown> | string;
  explanation?: string;
  /** On the last question of an applied task: one full reply, in light markdown. */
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

/**
 * The key of a marked question: the right option, or every one, or the number
 * for each field, with what the page says about each wrong answer it knows.
 */
function markedReference(check: AnswerCheck): Record<string, unknown> {
  return check.type === "number"
    ? {
        numbers: check.fields.map((f) => ({ field: f.label, value: f.answer, tolerance: f.tolerance })),
        ...(check.misses.length ? { wrong: check.misses.map((m) => ({ values: m.values, why: m.why })) } : {}),
      }
    : {
        options: check.options.filter((o) => o.correct).map((o) => o.text),
        wrong: check.options.filter((o) => !o.correct).map((o) => ({ option: o.text, why: o.why })),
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
    case "quiz": {
      const { questions, task } = parseQuiz(source);
      return Object.fromEntries(
        questions.map((q, i) => [
          quizCardId(q.id),
          {
            kind,
            reference: markedReference(q.check),
            explanation: q.a,
            // The full reply answers every question, so it sits with the last.
            ...(task && i === questions.length - 1 ? { example: task.example } : {}),
          },
        ]),
      );
    }
    case "qcard": {
      const spec = parseCard(source).spec!;
      return { [id]: { kind, reference: markedReference(spec.check), explanation: spec.answer } };
    }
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
    // The chapter each notebook practises, by its heading's id in this language.
    const practice = practiceIn(section.dirName, content.markdown, guide);
    const checks: CurriculumCheck[] = [];
    for (const f of guideFences(guide)) {
      if (!isCheckFence(f.lang)) continue;
      const ft = fenceText(f.lang, f.body, locale);
      const anchor = ft.anchor!;
      const common = { kind: KIND_NAME[f.lang], anchor, url: `${url}#${anchor}`, title: ft.title };
      if (f.lang === "quiz") {
        const { questions, task } = parseQuiz(f.body);
        (ft.questions ?? []).forEach((q, i) => {
          checks.push({
            id: q.id,
            ...common,
            grading: gradingForCheck(questions[i].check, locale),
            chapter: chapterOf(q.id),
            prompt: q.q,
            // An applied task says what its questions are about, for a reader of this file alone.
            facts: [...(task ? (ft.facts ?? []) : []), ...q.facts],
            ...(q.options ? { options: q.options } : {}),
            ...(q.fields ? { fields: q.fields } : {}),
            review: abs(reviewHref(questions[i].review)),
            hints: q.hints,
          });
        });
        continue;
      }
      const grading = gradingFor(f.lang, f.body, locale);
      const id = ft.cardIds[0];
      checks.push({
        id,
        ...common,
        grading,
        chapter: chapterOf(id),
        ...(ft.prompt ? { prompt: ft.prompt } : {}),
        ...(ft.facts?.length ? { facts: ft.facts } : {}),
        ...(ft.code?.length ? { code: ft.code } : {}),
        ...(ft.options?.length ? { options: ft.options } : {}),
        ...(ft.fields?.length ? { fields: ft.fields } : {}),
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
        exercises: nb.exercises ?? 0,
        minutes: nb.minutes ?? 0,
        chapter: practice.get(nb.filename) ?? "",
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

