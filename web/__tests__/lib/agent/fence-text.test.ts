/**
 * Every widget fence in all sixteen guides has a static text form in its
 * guide's language, and that form carries the question layer only.
 */
import { fenceText, fenceMarkdown } from "@/lib/agent/fence-text";
import { hintTiers, parseChallenge } from "@/lib/challenge-schema";
import { parseDebugCircuit } from "@/lib/debug-circuit-schema";
import { parseQuiz } from "@/lib/quiz-schema";
import { parseCard } from "@/lib/card-schema";
import { parsePredict } from "@/lib/predict-schema";
import { parseExpectation } from "@/lib/expectation-schema";
import { parseBlochTarget } from "@/lib/bloch-target-schema";
import { GUIDES, WIDGET_FENCES } from "../../_support/guides";

it("reads sixteen guides and finds their widgets", () => {
  expect(GUIDES).toHaveLength(16);
  expect(WIDGET_FENCES.length).toBeGreaterThan(300);
});

/** Strings that only the answer layer may hold, for one fence. */
function answerStrings(lang: string, body: string): { secrets: string[]; shown: string[] } {
  const data = JSON.parse(body) as Record<string, unknown>;
  if (lang === "qchallenge") {
    const s = parseChallenge(body).spec!;
    return { secrets: [s.target.program], shown: [s.starter] };
  }
  if (lang === "qdebug") {
    const s = parseDebugCircuit(body).spec!;
    return { secrets: [s.target.program], shown: [s.broken.program] };
  }
  if (lang === "quiz") {
    const { questions, task } = parseQuiz(body);
    return { secrets: [...questions.map((q) => q.a), ...(task ? [task.example] : [])], shown: [] };
  }
  if (lang === "qcard") return { secrets: [parseCard(body).spec!.answer], shown: [] };
  if (lang === "qblochtarget" && data.blind === true) {
    return { secrets: [(data.target as { program: string }).program], shown: [] };
  }
  return { secrets: [], shown: [] };
}

describe.each(WIDGET_FENCES.map((f) => [`${f.guide.file}:${f.start + 1} ${f.lang}`, f] as const))(
  "%s",
  (_name, f) => {
    const ft = fenceText(f.lang, f.body, f.guide.locale);

    it("has a title and a summary, and a prompt where it is a check", () => {
      expect(ft.error).toBeUndefined();
      expect(ft.title.trim()).not.toBe("");
      expect(ft.title).not.toMatch(/^(agent|widgets|quiz|reviewCard)\./);
      expect(ft.summary).not.toMatch(/^agent\./);
      if (ft.isCheck) {
        if (f.lang === "quiz") expect(ft.questions!.length).toBeGreaterThan(0);
        else expect(ft.prompt?.trim()).toBeTruthy();
        expect(ft.anchor).toMatch(/^check-/);
      }
    });

    it("carries no answer", () => {
      if (!ft.isCheck) return;
      const { secrets, shown } = answerStrings(f.lang, f.body);
      const everything = JSON.stringify(ft);
      for (const secret of secrets) {
        if (!secret.trim() || shown.includes(secret)) continue;
        expect(everything.includes(JSON.stringify(secret).slice(1, -1)) ? secret : "").toBe("");
      }
    });

    it("lists hints in the order the widget shows them, and when", () => {
      if (f.lang === "qchallenge" || f.lang === "qdebug") {
        // The widget shows a nudge and a recipe only after a wrong answer.
        const spec = (f.lang === "qchallenge" ? parseChallenge(f.body) : parseDebugCircuit(f.body)).spec!;
        const { nudge, recipe } = hintTiers(spec);
        expect(ft.hints).toEqual([]);
        expect(ft.hintsAfterMiss).toEqual([nudge, recipe].filter(Boolean));
      }
      if (f.lang === "qblochtarget") {
        const hint = parseBlochTarget(f.body).spec!.hint;
        expect(ft.hints).toEqual([]);
        expect(ft.hintsAfterMiss ?? []).toEqual(hint ? [hint] : []);
      }
      if (f.lang === "quiz") {
        const qs = parseQuiz(f.body).questions;
        expect(ft.questions!.map((q) => q.hints)).toEqual(qs.map((q) => (q.hint ? [q.hint] : [])));
      }
    });

    it("keeps a predict or expect card's explanation, shown only after a commit, out of the question layer", () => {
      if (f.lang !== "qpredict" && f.lang !== "qexpect") return;
      const hint = (f.lang === "qpredict" ? parsePredict(f.body) : parseExpectation(f.body)).spec!.hint;
      expect(ft.hints).toEqual([]);
      if (!hint) return;
      const md = fenceMarkdown(ft, "https://learn.quantumdev.io/learn/x", f.guide.locale, "https://learn.quantumdev.io/a.json");
      expect(JSON.stringify(ft).includes(JSON.stringify(hint).slice(1, -1))).toBe(false);
      expect(md.includes(hint)).toBe(false);
    });

    it("leaves no unfilled {placeholder} in a hint", () => {
      const all = [...ft.hints, ...(ft.hintsAfterMiss ?? []), ...(ft.questions ?? []).flatMap((q) => q.hints)];
      expect(all.filter((h) => /\{[a-zA-Z]+\}/.test(h))).toEqual([]);
    });

    it("labels an after-a-miss hint as such in markdown", () => {
      if (!ft.hintsAfterMiss?.length) return;
      const md = fenceMarkdown(ft, "https://learn.quantumdev.io/learn/x", f.guide.locale, "https://learn.quantumdev.io/a.json");
      const label = f.guide.locale === "es" ? "tras una respuesta incorrecta" : "shown after a wrong answer";
      expect(md.split(label).length - 1).toBe(ft.hintsAfterMiss.length);
    });

    it("writes markdown that quotes every line and links a check to its answer", () => {
      const md = fenceMarkdown(ft, "https://learn.quantumdev.io/learn/x", f.guide.locale, "https://learn.quantumdev.io/curriculum-answers.json");
      if (ft.anchor) expect(md).toContain(`<a id="${ft.anchor}"></a>`);
      const quoted = md.split("\n").filter((l) => !l.startsWith("<a id=") && l !== "");
      expect(quoted.every((l) => l.startsWith(">"))).toBe(true);
      if (ft.isCheck) expect(md).toContain(`curriculum-answers.json#${ft.cardIds[0]}`);
    });
  },
);

it("words a Spanish guide's widgets in Spanish", () => {
  const es = WIDGET_FENCES.find((f) => f.guide.locale === "es" && f.lang === "qchallenge")!;
  const ft = fenceText(es.lang, es.body, "es");
  expect(ft.title).toBe("Tu turno");
});

it("offers the predict and expect choices the widget offers", () => {
  const ft = fenceText("qpredict", JSON.stringify({ id: "x", prompt: "p", program: "H 0\nCNOT 0 1" }), "en");
  expect(ft.options).toEqual(["|00⟩", "|01⟩", "|10⟩", "|11⟩"]);
});
