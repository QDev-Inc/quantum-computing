import type { ReactNode } from "react";

/**
 * Question text: backtick-delimited spans become inline code, everything else
 * is plain text. Enough for a quiz or a recall card, and it keeps those
 * widgets free of the ESM-only markdown pipeline.
 *
 * `plain` drops the chip behind the code, for text on a filled option, where
 * the chip's own ink would not show.
 */
export function renderInline(text: string, plain = false): ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) => {
    if (part.length >= 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className={
            plain
              ? "font-mono text-[0.92em]"
              : "rounded-chip bg-accent/10 px-1.5 py-0.5 font-mono text-[0.85em] text-accent-dark"
          }
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}
