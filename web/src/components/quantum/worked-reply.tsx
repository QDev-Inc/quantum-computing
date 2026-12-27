"use client";

import { useMemo } from "react";
import { exampleBlocks, type ExampleBlock } from "./example-blocks";
import { renderInline } from "./inline-code";
import { useScrollRegion } from "@/hooks/use-scroll-region";
import { useLocale } from "@/i18n";

/**
 * One full reply to an applied task, folded away under the result. The quiz
 * renders it once every question has an answer, and on later visits beside the
 * last result; `onOpen` lets it note that the answers were on screen. Its text is the fence's `task.example` (lib/quiz-schema.ts).
 */

function Scrolls({ label, children }: { label: string; children: React.ReactNode }) {
  const region = useScrollRegion<HTMLDivElement>(label);
  return <div {...region.regionProps}>{children}</div>;
}

function Block({ block }: { block: ExampleBlock }) {
  const { t } = useLocale();
  switch (block.type) {
    case "h":
      return <h4 className="pt-1 text-sm font-medium text-(--ink)">{renderInline(block.text)}</h4>;
    case "p":
      return <p>{renderInline(block.text)}</p>;
    case "list":
      return (
        <ul className="list-disc space-y-1 pl-5">
          {block.items.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>
      );
    case "code":
      return (
        <Scrolls label={t("task.codeRegion")}>
          <pre className="w-max min-w-full rounded-control border border-(--bd) bg-(--field) px-3 py-2 font-mono text-xs text-(--text-primary)">
            <code>{block.text}</code>
          </pre>
        </Scrolls>
      );
    case "table":
      return (
        <Scrolls label={t("task.tableRegion")}>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr>
                {block.head.map((cell, i) => (
                  <th key={i} scope="col" className="border-b border-(--bd-2) py-1.5 pr-4 align-bottom font-medium text-(--ink)">
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, i) => (
                    <td key={i} className="border-b border-(--bd) py-1.5 pr-4 align-top tabular-nums">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Scrolls>
      );
  }
}

export function WorkedReply({ text, onOpen }: { text: string; onOpen: () => void }) {
  const { t } = useLocale();
  const blocks = useMemo(() => exampleBlocks(text), [text]);
  return (
    <details
      data-worked-reply
      className="border-t border-(--bd) px-4 py-4 sm:px-5"
      onToggle={(e) => {
        if (e.currentTarget.open) onOpen();
      }}
    >
      <summary className="w-fit cursor-pointer rounded-control text-sm font-medium text-(--text-primary) focus-ring">
        {t("task.example")}
      </summary>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-(--text-body)">
        {blocks.map((block, i) => (
          <Block key={i} block={block} />
        ))}
      </div>
    </details>
  );
}
