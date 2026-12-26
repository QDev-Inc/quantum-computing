import type { ReactNode } from "react";

/**
 * Backtick-delimited spans become inline-code chips; everything else is plain
 * text. Enough for quiz content, and it keeps the quiz free of the ESM-only
 * markdown pipeline.
 */
export function renderInline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) => {
    if (part.length >= 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="break-words rounded-chip bg-accent/10 px-1.5 py-0.5 font-mono text-[0.85em] text-accent-dark"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}
