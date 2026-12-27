/**
 * The static text form of every widget fence.
 *
 * A lesson's widgets mount in the browser, lazily, as the reader nears them.
 * Until then — and for good, for a reader that runs no script, a text-only
 * browser, a screen reader before hydration or an AI agent fetching the page —
 * this is what stands in: the activity's title, its question, the facts it is
 * built on and its hints, in the lesson's own language.
 *
 * THE QUESTION LAYER. A value is in a FenceText exactly when the page shows
 * it before an attempt, or, in `hintsAfterMiss` and labelled so, after a
 * wrong one. Before an attempt: a challenge's starter, a debug's broken
 * program, a predict or expect program and observable, a Bloch target's ket
 * unless the card is blind, a quiz question's or recall card's text with its
 * options in the order the page shows them or the labels of its number boxes,
 * its hint (on request) and a cost-estimate hint. After a miss: a challenge's or
 * debug's nudge and recipe, a Bloch target's hint. Never: a target program,
 * a quiz or card explanation, a number's value or tolerance, why an option is
 * wrong, a blind Bloch target, which option is correct, or
 * a predict or expect card's `hint`, which the widget shows only after the
 * learner commits, as the explanation of the answer. The reference answers
 * and those explanations are published apart, for after an attempt
 * (lib/agent/curriculum.ts, `curriculumAnswers`).
 *
 * Plain module: no "use client", no React. The lesson renderer calls it on
 * the server and hands the result to the client gate as a prop, so none of
 * the kernels it reads ship to the browser for it.
 */
import type { Locale } from "@/i18n/types";
import { agentT } from "@/lib/agent/agent-dict";
import { checkAnchorId, fenceCardIds, isCheckFence } from "@/lib/lesson-checks";
import { parseChallenge, hintTiers } from "@/lib/challenge-schema";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";
import { parsePredict } from "@/lib/predict-schema";
import { parseExpectation } from "@/lib/expectation-schema";
import { parseBlochTarget } from "@/lib/bloch-target-schema";
import { parseCostEstimate } from "@/lib/cost-estimate-schema";
import { optionOrder, type AnswerCheck } from "@/lib/answer-check";
import { parseQuiz, quizCardId } from "@/lib/quiz-schema";
import { sectionShort } from "@/i18n/section-title";
import { parseCard } from "@/lib/card-schema";
import { predictionTruth } from "@/lib/predict-grade";
import { expectationTruth, fmtExpectation } from "@/lib/expectation-grade";
import { costEstimateTruth, fillCostHint, fmtUsd } from "@/lib/cost-estimate-grade";
import { blochTargetTruth, clampToleranceDeg } from "@/lib/bloch-target-grade";
import { basisLabel } from "@/components/quantum/math";
import { diracString } from "@/components/quantum/state-readout";
import { parseScrolly } from "@/components/quantum/scrolly";
import { parseCorrelation } from "@/components/quantum/correlation";

export interface FenceCode {
  label: string;
  /** "qsim" (the playground's circuit language), "python" or "json". */
  language: string;
  text: string;
}

export interface FenceQuestion {
  /** The review card this question writes. */
  id: string;
  q: string;
  /** How it is answered: one option, every true one, or a number per field. */
  facts: string[];
  /** The options in the order the lesson shows them. */
  options?: string[];
  /** The label of each number box. */
  fields?: string[];
  hints: string[];
}

export interface FenceText {
  kind: string;
  isCheck: boolean;
  title: string;
  /** One sentence: what the widget lets a reader do. */
  summary: string;
  prompt?: string;
  code?: FenceCode[];
  facts?: string[];
  /** Ordered steps (a walkthrough's captions). */
  steps?: string[];
  /** The choices the widget offers, in its order, where they are deterministic. */
  options?: string[];
  /** The label of each number box, for a question answered with numbers. */
  fields?: string[];
  questions?: FenceQuestion[];
  /** Hints the page offers before an attempt, in the order it shows them. */
  hints: string[];
  /**
   * Hints the page shows only after a wrong attempt, in tier order: a
   * challenge's or debug's nudge then recipe, a Bloch target's hint. Never
   * rendered in the placeholder, which stands in before any attempt.
   */
  hintsAfterMiss?: string[];
  /** The id of the element a check is wrapped in (checkAnchorId). */
  anchor?: string;
  /** The review cards the fence makes, in widget order. */
  cardIds: string[];
  /** Set when the fence does not parse: the widget shows an error card. */
  error?: string;
}

/**
 * The heading each widget already shows, as a key in the widget dictionary.
 * A kind whose widget has no heading of its own reads `agent.widget.<kind>.title`.
 * Every kind in WIDGET_LANGS must be here: widget-coverage.test.ts checks.
 */
export const TITLE_KEY: Record<string, string> = {
  qsim: "widgets.lab.eyebrow",
  qscrub: "widgets.scrubber.eyebrow",
  qchallenge: "widgets.challenge.eyebrow",
  qpredict: "widgets.predict.eyebrow",
  qblochtarget: "widgets.bloch.targetEyebrow",
  qcostestimate: "widgets.costEstimate.eyebrow",
  qdebug: "widgets.debug.eyebrow",
  qexpect: "widgets.expect.eyebrow",
  quiz: "quiz.eyebrow",
  runnable: "widgets.runnable.eyebrow",
  qbloch: "widgets.bloch.buildEyebrow",
  qshots: "widgets.shots.eyebrow",
  qcorr: "widgets.correlation.eyebrow",
  qcost: "widgets.calc.eyebrow",
  qdevices: "widgets.devices.eyebrow",
  qtopo: "widgets.topology.eyebrow",
  qnoise: "widgets.noise.eyebrow",
  qgrover: "agent.widget.qgrover.title",
  qft: "agent.widget.qft.title",
  qdj: "agent.widget.qdj.title",
  qoptim: "agent.widget.qoptim.title",
  qencode: "widgets.encoding.eyebrow",
  qkernel: "widgets.kernel.eyebrow",
  qbarren: "widgets.barren.eyebrow",
  qvqc: "agent.widget.qvqc.title",
  qjw: "widgets.jw.eyebrow",
  qham: "widgets.ham.eyebrow",
  qvqe: "widgets.vqe.eyebrow",
  qpes: "widgets.pes.eyebrow",
  qjob: "widgets.job.eyebrow",
  qparam: "widgets.paramCompile.eyebrow",
  qcheckpoint: "widgets.checkpoint.eyebrow",
  qmetrics: "widgets.metrics.eyebrow",
  qcard: "reviewCard.eyebrow",
  qscrolly: "widgets.scrolly.eyebrow",
};

/** Widget kinds whose source is a qsim program ("qubits N" and one gate per line). */
const QSIM_SOURCE = new Set(["qsim", "qscrub", "qshots", "qnoise"]);

/** Widget kinds that take no source, or an optional JSON configuration. */
const JSON_SOURCE = new Set([
  "qbloch",
  "qcost",
  "qdevices",
  "qtopo",
  "qgrover",
  "qft",
  "qdj",
  "qoptim",
  "qencode",
  "qkernel",
  "qbarren",
  "qvqc",
  "qjw",
  "qham",
  "qvqe",
  "qpes",
  "qjob",
  "qparam",
  "qcheckpoint",
  "qmetrics",
]);

/** Every kind fenceText knows. widget-coverage.test.ts holds it equal to WIDGET_LANGS. */
export const FENCE_TEXT_KINDS: readonly string[] = [
  "qchallenge",
  "qdebug",
  "qpredict",
  "qexpect",
  "qblochtarget",
  "qcostestimate",
  "quiz",
  "qcard",
  "runnable",
  "qcorr",
  "qscrolly",
  ...QSIM_SOURCE,
  ...JSON_SOURCE,
];

const tiers = (spec: { hint?: string; hints?: string[] }): string[] => {
  const { nudge, recipe } = hintTiers(spec);
  return [nudge, recipe].filter((h): h is string => typeof h === "string" && h.trim() !== "");
};
const single = (hint: string | undefined): string[] => (hint && hint.trim() ? [hint] : []);

/** What a marked question offers before an attempt, and how it is answered. Never which option is right. */
function answerForm(
  cardId: string,
  check: AnswerCheck,
  t: (key: string, values?: Record<string, string | number>, count?: number) => string,
): Pick<FenceQuestion, "facts" | "options" | "fields"> {
  if (check.type === "number") {
    return { facts: [t("marked.typeNumber", undefined, check.fields.length)], fields: check.fields.map((f) => f.label) };
  }
  return {
    facts: [t(check.type === "choice" ? "marked.chooseOne" : "marked.chooseAll")],
    options: optionOrder(cardId, check.options.length).map((i) => check.options[i].text),
  };
}

/** The static text of one widget fence, in a lesson's language. */
export function fenceText(lang: string, source: string, locale: Locale): FenceText {
  const t = (key: string, values?: Record<string, string | number>, count?: number) =>
    agentT(locale, key, values, count);
  const cardIds = fenceCardIds(lang, source);
  const base: FenceText = {
    kind: lang,
    isCheck: isCheckFence(lang),
    title: TITLE_KEY[lang] ? t(TITLE_KEY[lang]) : lang,
    summary: t(`agent.widget.${lang}.summary`),
    hints: [],
    cardIds,
    anchor: cardIds[0] ? checkAnchorId(cardIds[0]) : undefined,
  };
  const failed = (error: string | undefined): FenceText => ({
    ...base,
    error: error ?? "unreadable",
    facts: [t("agent.fence.unparsed", { error: error ?? "" })],
  });

  switch (lang) {
    case "qchallenge": {
      const { spec, error } = parseChallenge(source);
      if (!spec) return failed(error);
      const py = spec.tier === "py";
      const facts: string[] = [];
      if (spec.qubits) facts.push(t("agent.fence.qubits", { n: spec.qubits }));
      if (spec.allowedGates?.length) facts.push(t("agent.fence.allowedGates", { gates: spec.allowedGates.join(", ") }));
      facts.push(t(py ? "agent.fence.pythonTier" : "agent.fence.language"));
      return {
        ...base,
        prompt: spec.prompt,
        facts,
        code: spec.starter.trim()
          ? [{ label: t("agent.fence.starter"), language: py ? "python" : "qsim", text: spec.starter }]
          : undefined,
        hints: [],
        hintsAfterMiss: tiers(spec),
      };
    }
    case "qdebug": {
      const { spec, error } = parseDebugCircuit(source);
      if (!spec) return failed(error);
      const facts: string[] = [];
      if (spec.qubits) facts.push(t("agent.fence.qubits", { n: spec.qubits }));
      if (spec.allowedGates?.length) facts.push(t("agent.fence.allowedGates", { gates: spec.allowedGates.join(", ") }));
      facts.push(t("agent.fence.language"));
      return {
        ...base,
        prompt: spec.prompt,
        facts,
        code: [{ label: t("agent.fence.broken"), language: "qsim", text: spec.broken.program }],
        hints: [],
        hintsAfterMiss: tiers(spec),
      };
    }
    case "qpredict": {
      const { spec, error } = parsePredict(source);
      if (!spec) return failed(error);
      const truth = predictionTruth(spec).truth;
      return {
        ...base,
        prompt: spec.prompt,
        facts: [t(spec.mode === "nonzero-states" ? "agent.fence.modeNonzero" : "agent.fence.modeTop")],
        code: [{ label: t("agent.fence.circuit"), language: "qsim", text: spec.program }],
        // The widget offers every basis state of the circuit's width, in index order.
        options: truth
          ? Array.from({ length: 1 << truth.n }, (_, i) => `|${basisLabel(i, truth.n)}⟩`)
          : undefined,
        // spec.hint is the explanation the widget shows after the learner
        // commits: it states the answer, so it is in the answers file only.
        hints: [],
      };
    }
    case "qexpect": {
      const { spec, error } = parseExpectation(source);
      if (!spec) return failed(error);
      const truth = expectationTruth(spec).truth;
      return {
        ...base,
        prompt: spec.prompt,
        facts: [t("agent.fence.observable", { observable: spec.observable }), t("agent.fence.answerValue")],
        code: [{ label: t("agent.fence.circuit"), language: "qsim", text: spec.program }],
        options: truth ? truth.options.map(fmtExpectation) : undefined,
        // As for predict: the hint is the post-commit explanation (answers file only).
        hints: [],
      };
    }
    case "qblochtarget": {
      const { spec, error } = parseBlochTarget(source);
      if (!spec) return failed(error);
      const truth = blochTargetTruth(spec).truth;
      const facts = [t("agent.fence.tolerance", { deg: clampToleranceDeg(spec.toleranceDeg) })];
      if (spec.blind) facts.push(t("agent.fence.fromMemory"));
      else if (truth) facts.push(t("agent.fence.target", { ket: diracString(truth.targetState, 1) }));
      // The widget shows the hint only after a wrong attempt.
      return { ...base, prompt: spec.prompt, facts, hints: [], hintsAfterMiss: single(spec.hint) };
    }
    case "qcostestimate": {
      const { spec, error } = parseCostEstimate(source);
      if (!spec) return failed(error);
      const truth = costEstimateTruth(spec).truth;
      return {
        ...base,
        prompt: spec.prompt,
        facts: [
          t("agent.fence.provider", {
            provider: spec.provider,
            shots: spec.shots,
            tasks: t("agent.fence.tasks", { count: spec.tasks }, spec.tasks),
          }),
          t("agent.fence.answerDollar"),
        ],
        // The order is a fixed per-card shuffle (seededOrder), so it is the order the page shows.
        options: truth ? truth.options.map(fmtUsd) : undefined,
        // Shown before an attempt, with the live rates filled in as the widget fills them.
        hints: single(spec.hint ? fillCostHint(spec.hint, spec) : undefined),
      };
    }
    case "quiz": {
      const { questions, placement, task, error } = parseQuiz(source);
      if (error) return failed(error);
      return {
        ...base,
        ...(placement
          ? {
              facts: [
                t("quiz.placementRule", {
                  pass: placement.pass,
                  total: questions.length,
                  lesson: sectionShort(t, placement.next, placement.next),
                }),
              ],
            }
          : {}),
        ...(task ? { title: t("task.eyebrow"), facts: [t("agent.fence.task", { minutes: task.minutes })] } : {}),
        questions: questions.map((q) => ({
          id: quizCardId(q.id),
          q: q.q,
          ...answerForm(quizCardId(q.id), q.check, t),
          hints: single(q.hint),
        })),
      };
    }
    case "qcard": {
      const { spec, error } = parseCard(source);
      if (!spec) return failed(error);
      return { ...base, prompt: spec.prompt, ...answerForm(spec.id, spec.check, t), hints: single(spec.hint) };
    }
    case "runnable":
      return { ...base, code: [{ label: t("agent.fence.python"), language: "python", text: source.replace(/\n+$/, "") }] };
    case "qcorr": {
      const parsed = parseCorrelation(source);
      let data: { prompt?: unknown; entangled?: unknown; product?: unknown } = {};
      try {
        data = JSON.parse(source);
      } catch {
        /* the widget's own parser words the failure */
      }
      if (!parsed.spec) return failed(parsed.error);
      const code: FenceCode[] = [];
      if (typeof data.entangled === "string") code.push({ label: t("agent.fence.entangled"), language: "qsim", text: data.entangled });
      if (typeof data.product === "string") code.push({ label: t("agent.fence.product"), language: "qsim", text: data.product });
      return { ...base, prompt: typeof data.prompt === "string" ? data.prompt : undefined, code };
    }
    case "qscrolly": {
      const parsed = parseScrolly(source);
      if (!parsed.spec) return failed(parsed.error);
      return { ...base, steps: parsed.spec.beats.map((b) => b.caption) };
    }
    case "qsim":
    case "qscrub":
    case "qshots":
    case "qnoise":
      return source.trim()
        ? { ...base, code: [{ label: t("agent.fence.circuit"), language: "qsim", text: source.trim() }] }
        : base;
    case "qbloch":
    case "qcost":
    case "qdevices":
    case "qtopo":
    case "qgrover":
    case "qft":
    case "qdj":
    case "qoptim":
    case "qencode":
    case "qkernel":
    case "qbarren":
    case "qvqc":
    case "qjw":
    case "qham":
    case "qvqe":
    case "qpes":
    case "qjob":
    case "qparam":
    case "qcheckpoint":
    case "qmetrics":
      return source.trim()
        ? { ...base, code: [{ label: t("agent.fence.config"), language: "json", text: source.trim() }] }
        : base;
  }
  // A token outside WIDGET_LANGS renders as an ordinary code block, never here.
  throw new Error(`fenceText: unknown widget kind "${lang}"`);
}

const quoteLines = (text: string): string =>
  text
    .split("\n")
    .map((l) => (l ? `> ${l}` : ">"))
    .join("\n");

const fenceFor = (text: string): string => {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((m) => m.length));
  return "`".repeat(longest + 1);
};

/**
 * One widget as markdown, for the lesson's markdown copy. A check carries its
 * anchor and the two links an agent needs: where to answer it, and where the
 * reference answer is for after an attempt. `answersUrl` is the answers file
 * in the lesson's language.
 */
export function fenceMarkdown(
  ft: FenceText,
  lessonUrl: string,
  locale: Locale,
  answersUrl: string,
): string {
  const t = (key: string, values?: Record<string, string | number>) => agentT(locale, key, values);
  const out: string[] = [];
  const head = ft.isCheck
    ? `**${t("agent.md.check")} · ${ft.title}**${ft.cardIds[0] ? ` (\`${ft.cardIds[0]}\`)` : ""}`
    : `**${ft.title}**`;
  if (ft.anchor) out.push(`<a id="${ft.anchor}"></a>`, "");
  const body: string[] = [head, "", ft.summary];
  if (ft.prompt) body.push("", ft.prompt);
  if (ft.facts?.length) body.push("", ...ft.facts.map((f) => `- ${f}`));
  if (ft.steps?.length) body.push("", ...ft.steps.map((s, i) => `${i + 1}. ${s}`));
  for (const c of ft.code ?? []) {
    const fence = fenceFor(c.text);
    body.push("", `${c.label}:`, "", `${fence}${c.language === "qsim" ? "text" : c.language}`, c.text, fence);
  }
  if (ft.options?.length) body.push("", `${t("agent.placeholder.options")}:`, "", ...ft.options.map((o) => `- ${o}`));
  if (ft.fields?.length) body.push("", ...ft.fields.map((f) => `- ${f}: ____`));
  ft.questions?.forEach((q, i) => {
    // Indented to stay inside the numbered item.
    const pad = " ".repeat(`${i + 1}. `.length);
    const choices = q.options ?? q.fields?.map((f) => `${f}: ____`) ?? [];
    body.push("", `${i + 1}. ${q.q} (\`${q.id}\`)`, "", ...q.facts.map((f) => `${pad}${f}:`), "");
    body.push(...choices.map((c) => `${pad}- ${c}`));
    q.hints.forEach((h, n) =>
      body.push("", `<details><summary>${t("agent.placeholder.hint", { n: n + 1 })}</summary>`, "", h, "", "</details>"),
    );
  });
  ft.hints.forEach((h, n) =>
    body.push("", `<details><summary>${t("agent.placeholder.hint", { n: n + 1 })}</summary>`, "", h, "", "</details>"),
  );
  (ft.hintsAfterMiss ?? []).forEach((h, n) =>
    body.push("", `<details><summary>${t("agent.md.hintAfterMiss", { n: n + 1 })}</summary>`, "", h, "", "</details>"),
  );
  if (ft.isCheck && ft.anchor) {
    const ids = ft.questions?.length ? ft.questions.map((q) => q.id) : ft.cardIds;
    const refs = ids.map((id) => `${answersUrl}#${id}`).join(" · ");
    body.push("", `${t("agent.md.answerOnPage")}: ${lessonUrl}#${ft.anchor} · ${t("agent.md.reference")}: ${refs}`);
  }
  out.push(quoteLines(body.join("\n")));
  return out.join("\n");
}
