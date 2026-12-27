"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { canMark, mark, optionOrder, readNumber, type Attempt, type Verdict } from "@/lib/answer-check";
import { recallSource, type MarkedQuestion as Question } from "@/lib/marked-question";
import { asksConfidence, ratingForPrediction } from "@/lib/challenge-review";
import { gradeCardIfDue, setCardContent, type CardLocation } from "@/lib/review-store";
import { nextIntervalDays } from "@/lib/review-schedule";
import { fitHash } from "@/lib/kept-work";
import { wasPeeked } from "@/lib/review-peek";
// The LEAN import paths (./error-card, ./answer-ui, not ./widget-ui): a
// question uses no math kernel, no state readout and no copy button.
import { EyebrowLabel, REVEAL_PANEL } from "./error-card";
import {
  ConfidenceToggle,
  KeptDueNote,
  OPTION_TONE,
  ScheduleNote,
  TryAgainButton,
  fieldClass,
  primaryActionClass,
  secondaryActionClass,
} from "./answer-ui";
import { renderInline } from "./inline-code";
import { useKeptMark } from "./use-kept-work";
import { useLocale } from "@/i18n";
import type { Locale } from "@/i18n/types";

/**
 * One marked question: the whole of a recall card, one row of a quiz, and the
 * same two again on /review. The learner commits an answer and the site marks
 * it (lib/answer-check.ts). There is no "reveal and rate yourself" here or
 * anywhere on the site.
 *
 * It follows the prediction widget. One commit locks the controls, "I don't
 * know" is a commit too, and the grade comes from the mark: right is "good",
 * a miss is "again", a right guess is "guess" (ratingForPrediction). The card
 * is graded only when it is due (gradeCardIfDue). In a lesson the last answer
 * is kept in this browser and shown on a later visit, withheld once the card
 * is due (kept-work). On /review nothing is kept or shown.
 *
 * It draws no card of its own: Quiz and RecallCard put it in theirs. The group
 * is named by the card's heading (`titleId`) and the question.
 */

/** A way back to a chapter. Within the lesson on screen it is a plain fragment link, which opens the chapter. */
export function RereadLink({ to }: { to: CardLocation }) {
  const { t } = useLocale();
  if (!to.href) return null;
  const label = to.chapter ? t("review.reread", { chapter: to.chapter }) : t("review.rereadLesson");
  const [path, fragment] = to.href.split("#");
  const here = typeof window !== "undefined" && window.location.pathname === path && fragment;
  return here ? (
    <a href={`#${fragment}`} data-reread className="text-action focus-ring">
      {label}
    </a>
  ) : (
    <Link href={to.href} data-reread className="text-action focus-ring">
      {label}
    </Link>
  );
}

const nowhere = (): CardLocation => ({});
const neverChanges = () => () => {};

// Full width and 44px tall, so an option is easy to hit on a phone and a long
// one wraps inside its own box.
const OPTION_CLASS =
  "flex min-h-11 w-full min-w-0 items-start rounded-control border px-3 py-2.5 text-left text-sm leading-normal interactive focus-ring disabled:cursor-default";

export function MarkedQuestion({
  question,
  surface = "lesson",
  lang,
  titleId,
  turn = 0,
  answerSeen = false,
  locate = nowhere,
  onAnswer,
}: {
  question: Question;
  surface?: "lesson" | "review";
  /** The language the question is written in, stored with its review card. */
  lang: Locale;
  /** The id of the card's heading, the first half of this group's name. */
  titleId: string;
  /** Moves the options to another fixed order: a card's review count on /review. */
  turn?: number;
  /** The answer was on screen before this mount (a quiz started again). */
  answerSeen?: boolean;
  /** Where the question is taught: cached with the card, and linked after a miss. Keep it stable. */
  locate?: () => CardLocation;
  /** Told whether the first answer was right, once there is one. Keep it stable. */
  onAnswer?: (cardId: string, right: boolean) => void;
}) {
  const { t } = useLocale();
  const uid = useId();
  const { cardId, check } = question;
  const lesson = surface === "lesson";

  const [order] = useState(() => (check.type === "number" ? [] : optionOrder(cardId, check.options.length, turn)));
  const [picks, setPicks] = useState<ReadonlySet<number>>(new Set());
  const [entries, setEntries] = useState<string[]>(() => (check.type === "number" ? check.fields.map(() => "") : []));
  const [committed, setCommitted] = useState<{ attempt: Attempt | null } | null>(null);
  const [graded, setGraded] = useState<{ days: number; assisted: boolean; guessed: boolean } | null>(null);
  const [guessing, setGuessing] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  // Why an answer was not marked, and the boxes it is about.
  const [notice, setNotice] = useState<{ text: string; boxes: number[] } | null>(null);
  // Persistent live region and focus target: the commit removes the button
  // that had focus (as in predict-widget).
  const outcomeRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLFieldSetElement>(null);

  const kept = useKeptMark({ cardId, fit: fitHash(check, question.prompt), check, enabled: lesson });

  useEffect(() => {
    if (committed) outcomeRef.current?.focus();
  }, [committed]);
  useEffect(() => {
    if (kept.retries > 0) answerRef.current?.querySelector<HTMLElement>("button, input")?.focus();
  }, [kept.retries]);

  // The chapter to read after a miss. A lesson's chapter is read off the page
  // (its title, the address bar), so it is read as a snapshot, never on a server.
  const whereRaw = useSyncExternalStore(neverChanges, () => JSON.stringify(locate()), () => "{}");
  const where = useMemo(() => JSON.parse(whereRaw) as CardLocation, [whereRaw]);

  // What /review needs to ask this again.
  useEffect(() => {
    setCardContent(cardId, {
      prompt: question.prompt,
      answer: question.explanation,
      kind: "recall",
      source: recallSource(question, lang),
      ...locate(),
    });
  }, [question, cardId, lang, locate]);

  const { first } = kept;
  useEffect(() => {
    if (first !== null) onAnswer?.(cardId, first);
  }, [first, cardId, onAnswer]);

  // What is on screen: this visit's commit, or the kept answer from an earlier
  // one. A kept answer is shown as it was marked; nothing is graded again.
  const shown = committed ?? kept.restored;
  const locked = shown !== null;
  const attempt = shown?.attempt ?? null;
  const verdict: Verdict | null = attempt ? mark(check, attempt) : null;
  const right = verdict?.correct === true;
  const shownPicks = attempt && "picks" in attempt ? new Set(attempt.picks) : locked ? new Set<number>() : picks;
  const shownEntries = attempt && "entries" in attempt ? attempt.entries : entries;
  const confidence = check.type === "choice" && asksConfidence(check.options.length);
  const missed =
    check.type === "multi" && verdict && !right
      ? check.options.filter((o, i) => o.correct && !shownPicks.has(i)).length
      : 0;

  const toggle = (i: number) => {
    if (locked) return;
    setNotice(null);
    setPicks((prev) => {
      if (check.type === "choice") return new Set([i]);
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  };

  const commit = (answer: Attempt | null) => {
    if (locked) return;
    const correct = answer !== null && mark(check, answer).correct;
    // Read before grading: grading moves the due window the mark belongs to.
    const assisted = wasPeeked(cardId) || kept.answerSeen || answerSeen;
    const guessed = confidence && guessing;
    const next = gradeCardIfDue(cardId, ratingForPrediction(correct, assisted, guessed));
    // A miss is "again" on its own merits; the note blames the look or the
    // guess only where that is what changed the grade.
    setGraded(
      next && {
        days: nextIntervalDays(next),
        assisted: assisted && correct,
        guessed: guessed && correct && !assisted,
      },
    );
    setNotice(null);
    setCommitted({ attempt: answer });
    kept.keep(answer, correct);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (locked) return;
    const answer: Attempt = check.type === "number" ? { entries } : { picks: [...picks].sort((a, b) => a - b) };
    if (canMark(check, answer)) {
      commit(answer);
      return;
    }
    if (check.type !== "number") {
      setNotice({ text: t("marked.pickFirst"), boxes: [] });
      return;
    }
    // Not a wrong answer: say which box the site could not read, and mark nothing.
    const unread = entries.flatMap((entry, i) => (readNumber(entry).length === 0 ? [i] : []));
    const garbled = unread.find((i) => entries[i].trim() !== "");
    setNotice({
      text:
        garbled === undefined ? t("marked.fillFirst") : t("marked.unreadable", { entry: entries[garbled].trim() }),
      boxes: unread,
    });
    answerRef.current?.querySelectorAll<HTMLInputElement>("input")[garbled ?? unread[0]]?.focus();
  };

  const tryAgain = () => {
    kept.retry();
    setPicks(new Set());
    setEntries((prev) => prev.map(() => ""));
    setCommitted(null);
    setGraded(null);
    setGuessing(false);
  };

  const optionTone = (i: number, correct: boolean): string => {
    if (!locked) return shownPicks.has(i) ? OPTION_TONE.selected : OPTION_TONE.neutral;
    if (correct) return OPTION_TONE.correct;
    return shownPicks.has(i) ? OPTION_TONE.wrong : OPTION_TONE.neutral;
  };
  // The same thing in words, for a reader of the accessibility tree.
  const optionWord = (i: number, correct: boolean): string | null => {
    if (!locked) return null;
    const picked = shownPicks.has(i);
    if (correct) return t(picked ? "marked.optionPickedRight" : "marked.optionRight");
    return picked ? t("marked.optionPickedWrong") : null;
  };

  const promptId = `${uid}-prompt`;
  return (
    <div role="group" aria-labelledby={`${titleId} ${promptId}`} data-question={cardId} className="min-w-0 flex-1">
      <p id={promptId} className="text-[0.95rem] leading-relaxed text-(--ink) [overflow-wrap:anywhere]">
        {renderInline(question.prompt)}
      </p>

      {question.hint && (
        <>
          <button
            type="button"
            onClick={() => setHintOpen((open) => !open)}
            aria-expanded={hintOpen}
            aria-controls={hintOpen ? `${uid}-hint` : undefined}
            className="mt-2.5 inline-flex min-h-9 items-center rounded-control border border-(--bd) px-3 py-1.5 text-xs font-medium text-(--text-primary) hover:border-(--bd-2) hover:bg-(--surface-accent-subtle) interactive focus-ring"
          >
            {hintOpen ? t("quiz.hideHint") : t("quiz.hint")}
          </button>
          {hintOpen && (
            <div
              id={`${uid}-hint`}
              role="group"
              aria-labelledby={`${uid}-hint-label ${promptId}`}
              className={`mt-3 rounded-control ${REVEAL_PANEL.warm} px-3.5 py-3`}
            >
              <EyebrowLabel strong tone="warm" id={`${uid}-hint-label`} className="mb-1 block">
                {t("quiz.hintLabel")}
              </EyebrowLabel>
              <p className="text-sm leading-relaxed text-(--text-body)">{renderInline(question.hint)}</p>
            </div>
          )}
        </>
      )}

      <form onSubmit={submit} noValidate>
        {check.type === "number" ? (
          <fieldset ref={answerRef} className="m-0 mt-4 min-w-0 border-0 p-0">
            <legend className="mb-1.5 text-xs text-caption">
              {t("marked.typeNumber", undefined, check.fields.length)}
            </legend>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {check.fields.map((field, i) => {
                const fieldId = `${uid}-field-${i}`;
                const ok = verdict?.fields?.[i];
                const bad = notice?.boxes.includes(i);
                return (
                  <div key={i} data-field={ok === undefined ? undefined : ok ? "right" : "wrong"} className="min-w-0 max-w-full">
                    <label id={`${fieldId}-label`} htmlFor={fieldId} className="block text-sm text-(--text-primary)">
                      {renderInline(field.label)}
                    </label>
                    <input
                      id={fieldId}
                      type="text"
                      // No inputMode: the iPhone number pad has no minus sign and no slash.
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      aria-labelledby={`${fieldId}-label ${promptId}`}
                      aria-invalid={bad || undefined}
                      aria-describedby={[bad ? `${uid}-notice` : "", locked ? `${fieldId}-mark` : ""].join(" ").trim() || undefined}
                      readOnly={locked}
                      value={locked && !attempt ? "" : shownEntries[i]}
                      onChange={(e) => {
                        const { value } = e.target;
                        setNotice(null);
                        setEntries((prev) => prev.map((old, k) => (k === i ? value : old)));
                      }}
                      className={`${fieldClass} mt-1 min-h-11 w-40 max-w-full px-3 py-2 font-mono text-base ${
                        ok === true
                          ? "border-(--border-accent)"
                          : ok === false || bad
                            ? "border-dashed border-(--border-strong)"
                            : ""
                      }`}
                    />
                    {locked && (
                      <p id={`${fieldId}-mark`} className="mt-1 text-sm text-(--text-primary)">
                        {ok ? (
                          <>
                            <span aria-hidden="true">✓ </span>
                            {t("marked.boxRight")}
                          </>
                        ) : (
                          <>
                            {ok === false && (
                              <>
                                <span aria-hidden="true">× </span>
                                {t("marked.boxWrong")}{" "}
                              </>
                            )}
                            {field.tolerance > 0
                              ? t("marked.theNumberWithin", { answer: field.answer, tolerance: field.tolerance })
                              : t("marked.theNumber", { answer: field.answer })}
                          </>
                        )}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            {!locked && <p className="mt-2 text-xs text-caption">{t("marked.numberHelp")}</p>}
          </fieldset>
        ) : (
          <fieldset ref={answerRef} disabled={locked} className="m-0 mt-4 min-w-0 border-0 p-0">
            <legend className="mb-1.5 text-xs text-caption">
              {t(check.type === "choice" ? "marked.chooseOne" : "marked.chooseAll")}
            </legend>
            {/* As in predict-widget: aria-pressed buttons for one pick, not
                radios without their arrow keys; checkboxes for several. */}
            <div className="flex flex-col gap-2">
              {order.map((i) => {
                const option = check.options[i];
                const word = optionWord(i, option.correct);
                const picked = shownPicks.has(i);
                return (
                  <button
                    key={i}
                    type="button"
                    role={check.type === "multi" ? "checkbox" : undefined}
                    aria-checked={check.type === "multi" ? picked : undefined}
                    aria-pressed={check.type === "choice" ? picked : undefined}
                    data-mark={!locked ? undefined : option.correct ? "right" : picked ? "wrong" : "other"}
                    onClick={() => toggle(i)}
                    className={`${OPTION_CLASS} ${optionTone(i, option.correct)}`}
                  >
                    {/* An option is a sentence to read, so its text is ink until the
                        marks take over; a filled one keeps its own light text. */}
                    <span
                      className={`min-w-0 flex-1 [overflow-wrap:anywhere]${locked || picked ? "" : " text-(--text-primary)"}`}
                    >
                      {renderInline(option.text, true)}
                      {word && <span className="sr-only"> ({word})</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {/* Not part of a kept answer: how sure they were is not recorded. */}
        {confidence && (!shown || (committed && attempt)) && (
          <ConfidenceToggle guessing={guessing} onChange={setGuessing} disabled={locked} />
        )}

        {!locked && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className={`min-h-11 ${primaryActionClass}`}>
              {t("marked.check")}
            </button>
            <button type="button" onClick={() => commit(null)} className={`min-h-11 ${secondaryActionClass}`}>
              {t("marked.dontKnow")}
            </button>
          </div>
        )}
      </form>

      {/* Here from the start, so each change of its text is announced. */}
      <div ref={outcomeRef} role="status" tabIndex={-1} className="focus:outline-none">
        {notice && (
          <p id={`${uid}-notice`} data-notice className="mt-3 text-sm text-(--text-primary)">
            {notice.text}
          </p>
        )}
        {shown && (
          <>
            {kept.restored && !committed && <p className="mt-4 text-xs text-caption">{t("marked.lastAnswer")}</p>}
            <div
              data-verdict={!attempt ? "dont-know" : right ? "right" : "wrong"}
              className={`mt-3 rounded-control px-3.5 py-3 ${attempt && !right ? REVEAL_PANEL.warm : REVEAL_PANEL.accent}`}
            >
              <p className="text-sm font-medium text-(--text-primary)">
                {!attempt
                  ? t("marked.hereIsTheAnswer")
                  : t(right ? "widgets.verdict.correct" : "widgets.verdict.wrong")}
              </p>
              {verdict?.whys.map((why, i) => (
                <p key={i} data-why className="mt-2 text-sm leading-relaxed text-(--text-body)">
                  {renderInline(why)}
                </p>
              ))}
              {missed > 0 && (
                <p data-missed className="mt-2 text-sm leading-relaxed text-(--text-body)">
                  {t("marked.missedRight", { count: missed }, missed)}
                </p>
              )}
              <EyebrowLabel strong className="mb-1 mt-3 block">
                {t("marked.explanation")}
              </EyebrowLabel>
              <p data-explanation className="text-sm leading-relaxed text-(--text-body)">
                {renderInline(question.explanation)}
              </p>
            </div>
            {graded && (
              <ScheduleNote days={graded.days} surface={surface} assisted={graded.assisted} guessed={graded.guessed} />
            )}
          </>
        )}
      </div>

      {/* /review puts its own link to the chapter under a card it counts as missed. */}
      {lesson && locked && !right && where.href && (
        <p className="mt-3 text-sm">
          <RereadLink to={where} />
        </p>
      )}
      {!locked && kept.due && !kept.answerSeen && <KeptDueNote onShow={kept.showKept} />}
      {lesson && locked && <TryAgainButton onClick={tryAgain} />}
    </div>
  );
}
