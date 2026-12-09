import type { Element, ElementContent, Root } from "hast";
import { chapterMeta, rehypeChapters } from "@/lib/rehype-chapters";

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

  it("counts an equation once, not once per KaTeX rendering", () => {
    const katex = el("span", [el("span", [text(Array.from({ length: 400 }, () => "x").join(" "))])], { className: ["katex"] });
    expect(chapterMeta([el("p", [katex])]).minutes).toBe(1);
  });
});
