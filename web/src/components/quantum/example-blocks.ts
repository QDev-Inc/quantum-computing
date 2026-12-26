/**
 * The blocks of an applied task's worked example.
 *
 * An example runs to several paragraphs with a list, a table or a program in
 * it, and the quiz family carries no markdown pipeline (it is ESM-only and
 * heavy). So the `example` string has a small, fixed grammar, and anything
 * else is a paragraph:
 *
 *   ### Heading          one line
 *   - item               consecutive lines
 *   | a | b |            consecutive lines; the first row is the header, and a
 *                        |---|---| row is dropped
 *   ``` ... ```          code, blank lines and all
 *
 * Backticks inside a line are inline code (inline-code.tsx).
 */
export type ExampleBlock =
  | { type: "p" | "h" | "code"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][] };

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

const SEPARATOR = /^\|?(\s*:?-{3,}:?\s*\|)*\s*:?-{3,}:?\s*\|?$/;

export function exampleBlocks(text: string): ExampleBlock[] {
  const out: ExampleBlock[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const take = (keep: (l: string) => boolean) => {
      const from = i;
      while (i < lines.length && keep(lines[i])) i += 1;
      return lines.slice(from, i);
    };
    if (line.startsWith("```")) {
      i += 1;
      out.push({ type: "code", text: take((l) => !l.startsWith("```")).join("\n") });
      i += 1;
    } else if (line.startsWith("### ")) {
      out.push({ type: "h", text: line.slice(4).trim() });
      i += 1;
    } else if (line.startsWith("- ")) {
      out.push({ type: "list", items: take((l) => l.startsWith("- ")).map((l) => l.slice(2).trim()) });
    } else if (line.startsWith("|")) {
      const [head, ...rows] = take((l) => l.startsWith("|")).filter((l) => !SEPARATOR.test(l.trim())).map(cells);
      out.push({ type: "table", head: head ?? [], rows });
    } else {
      out.push({
        type: "p",
        text: take((l) => l.trim() !== "" && !/^(```|### |- |\|)/.test(l)).join(" "),
      });
    }
  }
  return out;
}
