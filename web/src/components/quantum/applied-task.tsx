"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cardShell, EyebrowLabel, REVEAL_PANEL } from "./error-card";
import { exampleBlocks, type ExampleBlock } from "./example-blocks";
import { renderInline } from "./inline-code";
import { RATING_CHOSEN, RATING_ORDER, RATING_TONE } from "./rating-row";
import { useKeptSource } from "./use-kept-work";
import { quizCardId, type AppliedTaskQuestion } from "@/lib/quiz-schema";
import { MAX_KEPT_CODE, taskFit } from "@/lib/kept-work";
import { gradeCardIfDue } from "@/lib/review-store";
import { nextIntervalDays, reviewDayPhrase, type Rating } from "@/lib/review-schedule";
import { useScrollRegion } from "@/hooks/use-scroll-region";
import { useLocale } from "@/i18n";

/**
 * An applied task: the card under a brief in a lesson's "Put it to work"
 * chapter. The learner writes an answer, then opens one worked example and
 * judges their own answer against a short list.
 *
 * The order is the point, so the card holds it:
 *
 *   1. What a good answer does (`rubric`) is on the page from the start.
 *   2. The worked example opens once the learner has written at least a
 *      sentence. The button is never `disabled`: it keeps its place in the tab
 *      order, says why it will not open yet, and pressing it early moves to
 *      the answer box. A learner who is stuck opens it by writing what they
 *      tried and where they stopped, and the card tells them so. The gate asks
 *      for an attempt; it cannot and does not judge one.
 *   3. After it, their text stays on the page above the example and each
 *      line of the list takes a tick. The ticks are for the learner: nothing
 *      is scored, stored or sent.
 *   4. The rating is the quiz's own, and schedules the card's short question.
 *
 * The answer is kept in this browser (kept-work, kind "task") as it is typed,
 * so a reload does not lose it, and goes into the progress backup. The card
 * says so only while it is true: when the browser refuses to store the text,
 * or the box is full, it says that instead.
 */

/** Characters of the learner's own before the example opens: about one short sentence. */
export const TASK_MIN_ANSWER = 30;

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

export function AppliedTask({ item }: { item: AppliedTaskQuestion }) {
  const { t } = useLocale();
  const id = useId();
  const answer = useKeptSource({ kind: "task", id: item.id, fit: taskFit(item.id), starter: "", enabled: true });
  const [asked, setAsked] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  const [rating, setRating] = useState<Rating | null>(null);
  const [outcome, setOutcome] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const example = useRef<HTMLDivElement>(null);
  const toggled = useRef(false);
  const blocks = useMemo(() => exampleBlocks(item.example), [item.example]);

  const written = answer.code.trim();
  const ready = written.length >= TASK_MIN_ANSWER;
  const open = asked && ready;
  const full = answer.code.length >= MAX_KEPT_CODE;

  const onExample = () => {
    if (ready) {
      toggled.current = true;
      setAsked(!open);
    } else field.current?.focus();
  };
  // Opening swaps the list and the box above the button for the learner's own
  // text, whole, so everything below moves by up to a screen or more. Go to
  // what was asked for: the example when it opens, the button when it closes.
  useEffect(() => {
    if (!toggled.current) return;
    toggled.current = false;
    const target = open ? example.current : toggle.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: open ? "start" : "center" });
  }, [open]);
  const onRate = (next: Rating) => {
    const graded = gradeCardIfDue(quizCardId(item.id), next);
    setRating(next);
    setOutcome(
      graded
        ? t("quiz.outcomeScheduled", { phrase: reviewDayPhrase(nextIntervalDays(graded), t) })
        : t("quiz.outcomeNoop"),
    );
  };
  const tick = (i: number) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  const button =
    "rounded-control border px-3 py-1.5 text-sm font-medium text-(--text-primary) interactive focus-ring";
  return (
    <div role="group" aria-labelledby={`${id}-title`} className={`not-prose my-8 overflow-hidden ${cardShell}`}>
      <div className="border-b border-(--bd) px-4 py-3 sm:px-5">
        <EyebrowLabel as="h3" id={`${id}-title`} strong>
          {t("task.eyebrow")}
        </EyebrowLabel>
      </div>

      <div className="space-y-5 px-4 py-5 sm:px-5">
        <div className="space-y-2">
          <p className="text-sm leading-relaxed text-(--mut)">{t("task.intro")}</p>
          <p id={`${id}-q`} className="text-[0.95rem] leading-relaxed text-(--ink)">
            {renderInline(item.q)}
          </p>
        </div>

        {!open && (
          <div>
            <p id={`${id}-rubric`} className="mb-2 text-sm font-medium text-(--ink)">
              {t("task.lookFor")}
            </p>
            <ul aria-labelledby={`${id}-rubric`} className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-(--mut)">
              {item.rubric.map((line, i) => (
                <li key={i}>{renderInline(line)}</li>
              ))}
            </ul>
          </div>
        )}

        {open ? (
          <div data-attempt-shown className="rounded-control border border-(--bd) px-3.5 py-3">
            <EyebrowLabel strong className="mb-1 block">
              {t("attempt.yours")}
            </EyebrowLabel>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-(--mut)">{written}</p>
          </div>
        ) : (
          <div>
            <label id={`${id}-label`} htmlFor={`${id}-answer`} className="mb-1 block text-sm font-medium text-(--ink)">
              {t("attempt.yours")}
            </label>
            <textarea
              ref={field}
              id={`${id}-answer`}
              data-attempt
              value={answer.code}
              onChange={(e) => answer.setCode(e.target.value)}
              rows={8}
              // A longer text would not be kept, so it cannot be typed.
              maxLength={MAX_KEPT_CODE}
              autoComplete="off"
              aria-describedby={`${id}-q ${id}-note ${id}-gate`}
              className="w-full resize-y rounded-control border border-(--bd) bg-(--field) px-3 py-2 text-sm leading-relaxed text-(--ink) focus-ring"
            />
            <p
              id={`${id}-note`}
              role="status"
              className={answer.stored && !full ? "mt-1 text-xs text-caption" : "mt-1 text-sm text-(--text-primary)"}
            >
              {!answer.stored
                ? t("task.notStored")
                : full
                  ? t("task.full", { max: MAX_KEPT_CODE.toLocaleString("en-US") })
                  : t("task.note")}
            </p>
          </div>
        )}

        <div>
          <div className="flex flex-wrap items-center gap-2">
            {item.hint && (
              <button
                type="button"
                onClick={() => setHintOpen((v) => !v)}
                aria-expanded={hintOpen}
                aria-controls={hintOpen ? `${id}-hint` : undefined}
                className={`${button} border-(--bd) hover:border-(--bd-2) hover:bg-(--surface-accent-subtle)`}
              >
                {hintOpen ? t("quiz.hideHint") : t("quiz.hint")}
              </button>
            )}
            <button
              ref={toggle}
              type="button"
              onClick={onExample}
              aria-expanded={open}
              aria-controls={open ? `${id}-example` : undefined}
              aria-disabled={!ready || undefined}
              aria-describedby={ready ? undefined : `${id}-gate`}
              // Locked is a dashed outline, open to press a solid one.
              className={`${button} ${
                ready
                  ? "border-(--border-strong) hover:bg-(--surface-accent-subtle)"
                  : "border-dashed border-(--border-strong) text-(--text-secondary)"
              }`}
            >
              {open ? t("task.hide") : t("task.show")}
            </button>
          </div>
          {/* One live line: why the example is closed, then that it can open. */}
          <p id={`${id}-gate`} role="status" className={open ? "sr-only" : "mt-2 text-sm text-(--text-secondary)"}>
            {open ? "" : ready ? t("task.ready") : t("task.locked")}
          </p>
        </div>

        {item.hint && hintOpen && (
          <div
            id={`${id}-hint`}
            role="group"
            aria-label={t("quiz.hintLabel")}
            className={`rounded-control ${REVEAL_PANEL.warm} px-3.5 py-3 text-sm leading-relaxed text-(--mut)`}
          >
            {renderInline(item.hint)}
          </div>
        )}

        {open && (
          <>
            <div
              ref={example}
              id={`${id}-example`}
              role="group"
              aria-labelledby={`${id}-example-title`}
              tabIndex={-1}
              // Clears the chapter heading pinned under the nav, as a check's anchor does.
              className={`scroll-mt-[calc(var(--chapter-head-h,4.5rem)-0.75rem)] space-y-3 rounded-control focus-ring ${REVEAL_PANEL.accent} px-3.5 py-3 text-sm leading-relaxed text-(--mut)`}
            >
              <EyebrowLabel strong id={`${id}-example-title`} className="block">
                {t("task.example")}
              </EyebrowLabel>
              <p className="text-(--ink)">{renderInline(item.a)}</p>
              {blocks.map((block, i) => (
                <Block key={i} block={block} />
              ))}
            </div>

            <fieldset aria-describedby={`${id}-ticks`}>
              <legend className="text-sm font-medium text-(--ink)">{t("task.compare")}</legend>
              <p id={`${id}-ticks`} className="mb-2 mt-1 text-xs text-caption">
                {t("task.ticksNote")}
              </p>
              {item.rubric.map((line, i) => (
                <label key={i} className="flex cursor-pointer items-start gap-3 py-1 text-sm leading-relaxed text-(--mut)">
                  <input
                    type="checkbox"
                    checked={ticked.has(i)}
                    onChange={() => tick(i)}
                    className="mt-1 h-4 w-4 shrink-0 accent-(--accent) focus-ring"
                  />
                  <span>{renderInline(line)}</span>
                </label>
              ))}
            </fieldset>

            <div role="group" aria-labelledby={`${id}-rate`} className="border-t border-(--bd) pt-4">
              <p id={`${id}-rate`} className="mb-2 text-sm font-medium text-(--ink)">
                {t("task.howWell")}
              </p>
              <div className="flex flex-wrap gap-2">
                {RATING_ORDER.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onRate(r)}
                    aria-pressed={rating === r}
                    className={`rounded-control border px-3 py-1.5 text-sm font-medium interactive focus-ring ${
                      rating === r ? RATING_CHOSEN : RATING_TONE
                    }`}
                  >
                    {t(`quiz.${r}`)}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-caption">{t("task.rateNote")}</p>
            </div>
          </>
        )}
        <p role="status" className={outcome ? "text-sm text-caption" : "sr-only"}>
          {outcome}
        </p>
      </div>
    </div>
  );
}
