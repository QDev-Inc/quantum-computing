import type { Element, ElementContent, Root } from "hast";
import { chapterChecks, chapterMeta, rehypeChapters } from "@/lib/rehype-chapters";
import { parseChapterChecks } from "@/lib/lesson-checks";

const el = (tagName: string, children: ElementContent[] = [], properties = {}): Element => ({
  type: "element",
  tagName,
  properties,
  children,
});
const text = (value: string): ElementContent => ({ type: "text", value });
const p = (words: number) => el("p", [text(Array.from({ length: words }, () => "word").join(" "))]);
const widget = (lang = "qsim") => el("pre", [el("code", [text("H 0")], { className: [`language-${lang}`] })]);
const code = () => el("pre", [el("code", [text("x = 1")], { className: ["language-python"] })]);

function run(children: ElementContent[]): Element[] {
  const tree: Root = { type: "root", children };
  rehypeChapters()(tree);
  return tree.children as Element[];
}
const tags = (nodes: Element[]) => nodes.map((n) => n.tagName);

describe("rehypeChapters", () => {
  it("leaves the title and lede alone and wraps each ## section", () => {
    const out = run([el("h1"), p(20), el("h2"), p(10), widget(), el("h2"), p(10)]);
    expect(tags(out)).toEqual(["h1", "p", "lesson-chapter", "lesson-chapter"]);
    expect(out[2].properties).toMatchObject({ dataIndex: 0, dataTotal: 2, dataLevel: 2, dataWidgets: 1 });
    expect(out[3].properties).toMatchObject({ dataIndex: 1, dataTotal: 2, dataWidgets: 0 });
    // The heading stays first, so the renderer can read its id and its text.
    expect((out[2].children[0] as Element).tagName).toBe("h2");
    expect(out[2].children).toHaveLength(3);
  });

  it("keeps a short section with sub-headings whole", () => {
    // "References": three ### lists, a minute of reading.
    const out = run([el("h2"), el("h3"), p(20), el("h3"), p(20), el("h3"), p(20)]);
    expect(tags(out)).toEqual(["lesson-chapter"]);
  });

  it("splits a long container section into its ### parts", () => {
    // "Concepts": half an hour across several parts.
    const part = () => [el("h3"), p(600), widget(), widget()];
    const out = run([el("h2"), p(12), ...part(), ...part(), el("h2"), p(10)]);
    // The container's heading and opening line stay as a plain divider.
    expect(tags(out)).toEqual(["h2", "p", "lesson-chapter", "lesson-chapter", "lesson-chapter"]);
    expect(out[2].properties).toMatchObject({ dataIndex: 0, dataLevel: 3, dataTotal: 3 });
    expect(out[3].properties).toMatchObject({ dataIndex: 1, dataLevel: 3 });
    expect(out[4].properties).toMatchObject({ dataIndex: 2, dataLevel: 2 });
  });

  it("does nothing to a document with no ## heading", () => {
    expect(tags(run([el("h1"), p(5)]))).toEqual(["h1", "p"]);
  });
});

describe("chapterMeta", () => {
  it("never reports less than a minute", () => {
    expect(chapterMeta([p(3)])).toEqual({ minutes: 1, widgets: 0 });
  });

  it("counts widgets, and not ordinary code, as interactive", () => {
    expect(chapterMeta([widget(), widget("quiz"), widget("runnable"), code()]).widgets).toBe(3);
  });

  it("grows with the prose and with the widgets", () => {
    const short = chapterMeta([p(180)]).minutes;
    expect(chapterMeta([p(1800)]).minutes).toBeGreaterThan(short);
    expect(chapterMeta([p(180), widget(), widget(), widget(), widget()]).minutes).toBeGreaterThan(short);
  });

  it("takes an applied task's own time, and does not split its chapter for it", () => {
    const task = JSON.stringify({ questions: [{ id: "t", q: "q", a: "a", rubric: ["r"], example: "e", minutes: 50 }] });
    const fence = el("pre", [el("code", [text(task)], { className: ["language-quiz"] })]);
    expect(chapterMeta([p(180), fence])).toEqual({ minutes: 50, widgets: 1 });
    // Reading time still wins where it is the longer of the two.
    expect(chapterMeta([p(180 * 60), fence]).minutes).toBeGreaterThan(60);
    const out = run([el("h2"), el("h3"), p(20), el("h3"), p(20), fence]);
    expect(tags(out)).toEqual(["lesson-chapter"]);
    expect(out[0].properties).toMatchObject({ dataMinutes: 50 });
  });

  it("gives a quiz time for each of its questions, not for the one widget it is", () => {
    const quiz = (n: number) => {
      const questions = Array.from({ length: n }, (_, i) => ({ id: `q${i}`, q: "?", a: "!" }));
      return el("pre", [el("code", [text(JSON.stringify({ questions }))], { className: ["language-quiz"] })]);
    };
    const card = el("pre", [el("code", [text('{"id":"c","prompt":"?","answer":"!"}')], { className: ["language-qcard"] })]);
    expect(chapterMeta([quiz(10)])).toEqual({ minutes: 15, widgets: 1 });
    expect(chapterMeta([quiz(1)]).minutes).toBe(chapterMeta([card]).minutes);
    // Ten questions in one fence are as much work as ten cards.
    expect(chapterMeta([quiz(10)]).minutes).toBe(chapterMeta(Array.from({ length: 10 }, () => card)).minutes);
  });

  it("counts an equation once, not once per KaTeX rendering", () => {
    const katex = el("span", [el("span", [text(Array.from({ length: 400 }, () => "x").join(" "))])], { className: ["katex"] });
    expect(chapterMeta([el("p", [katex])]).minutes).toBe(1);
  });
});

describe("a chapter's checks", () => {
  const fence = (lang: string, source: string) =>
    el("pre", [el("code", [text(source)], { className: [`language-${lang}`] })]);

  it("stamps each chapter with the review cards its fences make, in reading order", () => {
    const out = run([
      el("h2"),
      fence("qpredict", '{"id":"p1"}'),
      p(10),
      fence("quiz", '{"questions":[{"id":"q1"},{"id":"q2"}]}'),
      el("h2"),
      fence("qsim", "H 0"),
      el("h2"),
      fence("qcard", '{"id":"c1","prompt":"p","answer":"a"}'),
    ]);
    expect(out.map((chapter) => parseChapterChecks(chapter.properties.dataChecks))).toEqual([
      [
        { id: "predict:p1", anchor: "predict:p1" },
        // A quiz's questions are separate cards in one widget.
        { id: "quiz:q1", anchor: "quiz:q1" },
        { id: "quiz:q2", anchor: "quiz:q1" },
      ],
      [],
      [{ id: "c1", anchor: "c1" }],
    ]);
  });

  it("finds a check inside a list or a folded passage, and keeps its source whole", () => {
    const split = el("pre", [el("code", [text('{"id":'), text('"two words"}')], { className: ["language-qcard"] })]);
    expect(chapterChecks([el("details", [el("ul", [el("li", [split])])])]).map((c) => c.id)).toEqual(["two words"]);
  });

  it("gives each part of a split section its own checks", () => {
    const part = (id: string) => [el("h3"), p(600), widget(), widget(), fence("qcard", `{"id":"${id}"}`)];
    const out = run([el("h2"), ...part("a"), ...part("b")]).filter((n) => n.tagName === "lesson-chapter");
    expect(out.map((chapter) => parseChapterChecks(chapter.properties.dataChecks).map((c) => c.id))).toEqual([["a"], ["b"]]);
  });
});

describe("parseChapterChecks", () => {
  it("reads nothing from anything that is not the stamped list", () => {
    for (const raw of [undefined, "", "nope", "{}", '[["only-one"]]', "[[1,2]]", 7]) {
      expect(parseChapterChecks(raw)).toEqual([]);
    }
  });
});
