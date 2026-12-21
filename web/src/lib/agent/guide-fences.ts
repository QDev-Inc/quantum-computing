/**
 * The fenced blocks of a guide, top level only, with the line each opens on.
 * The same reading of a fence as lesson-checks' extractGuideChecks: a fence
 * opens with three or more backticks or tildes indented at most three spaces,
 * and closes with a run of the same character at least as long.
 */
export interface GuideFence {
  lang: string;
  body: string;
  /** 0-based line of the opening fence. */
  start: number;
  /** 0-based line of the closing fence. */
  end: number;
}

export function guideFences(markdown: string): GuideFence[] {
  const out: GuideFence[] = [];
  const lines = markdown.split("\n");
  let open: { marker: string; lang: string; start: number; body: string[] } | null = null;
  lines.forEach((line, i) => {
    if (open) {
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (close && close[1][0] === open.marker[0] && close[1].length >= open.marker.length) {
        out.push({ lang: open.lang, body: open.body.join("\n"), start: open.start, end: i });
        open = null;
      } else open.body.push(line);
      return;
    }
    const m = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
    if (m) open = { marker: m[1], lang: m[2], start: i, body: [] };
  });
  return out;
}
