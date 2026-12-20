import type { Html, Parent, Root, RootContent } from "mdast";

/**
 * Lets a lesson guide fold a passage away with GitHub's own syntax:
 *
 *     <details>
 *     <summary>Prefer your own machine?</summary>
 *
 *     ...ordinary markdown...
 *
 *     </details>
 *
 * GitHub renders that natively, so the guide reads the same in both places.
 * The lesson renderer passes no raw HTML through (there is no rehype-raw, on
 * purpose), so without this step the two tags would be dropped and the folded
 * passage would show open, under no heading. This step recognises exactly that
 * shape, an opening block holding `<details>` and a one-line `<summary>`, and
 * a later sibling block holding only `</details>`, and turns the blocks between
 * them into a real `<details>` element. Any other HTML is left as it was.
 *
 * The summary is plain text. A guide that needs more than that in a summary
 * needs a heading instead.
 */
const OPEN = /^<details>\s*<summary>([^<]+)<\/summary>\s*$/;
const CLOSE = /^<\/details>\s*$/;

export function remarkDetails() {
  return (tree: Root) => {
    fold(tree);
  };
}

function fold(parent: Parent) {
  const out: RootContent[] = [];
  const kids = parent.children as RootContent[];
  for (let i = 0; i < kids.length; i++) {
    const node = kids[i];
    const open = node.type === "html" ? OPEN.exec((node as Html).value.trim()) : null;
    if (open) {
      const end = kids.findIndex(
        (k, j) => j > i && k.type === "html" && CLOSE.test((k as Html).value.trim()),
      );
      if (end !== -1) {
        const body = kids.slice(i + 1, end);
        const holder = { type: "details", children: body } as unknown as Parent;
        fold(holder);
        out.push({
          type: "details",
          data: { hName: "details" },
          children: [
            {
              type: "detailsSummary",
              data: { hName: "summary" },
              children: [{ type: "text", value: open[1].trim() }],
            },
            ...holder.children,
          ],
        } as unknown as RootContent);
        i = end;
        continue;
      }
    }
    if ("children" in node && Array.isArray((node as Parent).children)) fold(node as Parent);
    out.push(node);
  }
  parent.children = out as Parent["children"];
}
