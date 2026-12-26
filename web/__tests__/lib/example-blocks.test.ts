import { exampleBlocks } from "@/components/quantum/example-blocks";

describe("exampleBlocks", () => {
  it("reads every block kind, in order", () => {
    expect(
      exampleBlocks("### Head\nline one\nline two\n\n- a\n- b\n| x | y |\n| --- | ---: |\n| 1 | 2 |\nafter\n```\na\n\n- b\n```\nend"),
    ).toEqual([
      { type: "h", text: "Head" },
      { type: "p", text: "line one line two" },
      { type: "list", items: ["a", "b"] },
      { type: "table", head: ["x", "y"], rows: [["1", "2"]] },
      { type: "p", text: "after" },
      { type: "code", text: "a\n\n- b" },
      { type: "p", text: "end" },
    ]);
  });

  it("ends on an unclosed code block, a bare marker and an empty string", () => {
    expect(exampleBlocks("```\na")).toEqual([{ type: "code", text: "a" }]);
    expect(exampleBlocks("#### not a heading here")).toEqual([{ type: "p", text: "#### not a heading here" }]);
    expect(exampleBlocks("")).toEqual([]);
  });

  it("keeps a sentence that holds a ket as a sentence", () => {
    expect(exampleBlocks("the state is |00⟩ + |11⟩")).toEqual([{ type: "p", text: "the state is |00⟩ + |11⟩" }]);
  });
});
