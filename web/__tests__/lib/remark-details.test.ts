import type { Root } from "mdast";
import { remarkDetails } from "@/lib/remark-details";

// The mdast remark-parse produces for a guide's folded passage (checked
// against remark-parse 11): the opening tags arrive as ONE html block, the
// body as ordinary blocks, and the closing tag as its own html block.
function guide(): Root {
  return {
    type: "root",
    children: [
      { type: "paragraph", children: [{ type: "text", value: "Nothing to install." }] },
      { type: "html", value: "<details>\n<summary>Prefer your own machine?</summary>" },
      { type: "code", lang: "bash", value: "pip install numpy" },
      { type: "paragraph", children: [{ type: "text", value: "That is the whole setup." }] },
      { type: "html", value: "</details>" },
      { type: "paragraph", children: [{ type: "text", value: "After." }] },
    ],
  };
}

describe("remarkDetails", () => {
  it("folds the blocks between <details> and </details> into one details element", () => {
    const tree = guide();
    remarkDetails()(tree);
    expect(tree.children.map((c) => c.type)).toEqual(["paragraph", "details", "paragraph"]);
    const details = tree.children[1] as unknown as {
      data: { hName: string };
      children: { type: string; data?: { hName: string }; children?: { value: string }[] }[];
    };
    expect(details.data.hName).toBe("details");
    const [summary, ...body] = details.children;
    expect(summary.data?.hName).toBe("summary");
    expect(summary.children?.[0].value).toBe("Prefer your own machine?");
    expect(body.map((b) => b.type)).toEqual(["code", "paragraph"]);
  });

  it("leaves unmatched or other HTML exactly as it was", () => {
    const tree: Root = {
      type: "root",
      children: [
        { type: "html", value: "<details>\n<summary>No closing tag</summary>" },
        { type: "paragraph", children: [{ type: "text", value: "x" }] },
        { type: "html", value: "<!-- browser-runnable -->" },
      ],
    };
    const before = JSON.stringify(tree);
    remarkDetails()(tree);
    expect(JSON.stringify(tree)).toBe(before);
  });
});
