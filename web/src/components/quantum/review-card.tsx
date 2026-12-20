"use client";

import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  getCardStateRaw,
  gradeCardIfDue,
  setCardContent,
  PROGRESS_EVENT_NAME,
} from "@/lib/review-store";
import { useCardLocation } from "@/lib/chapter-location";
import {
  nextIntervalDays,
  parseCardState,
  reviewDayPhrase,
  type CardState,
  type Rating,
} from "@/lib/review-schedule";
// The LEAN import path (./error-card, not ./widget-ui) — this card uses no
// math, no state readout and no copy button, and widget-ui would pull all three
// into its chunk. See error-card.tsx's module doc.
import { cardShell, ErrorCard, EyebrowLabel, REVEAL_PANEL } from "./error-card";
import { useLocale } from "@/i18n";
import { AttemptCompare, AttemptField } from "./attempt-field";

/**
 * A spaced-repetition review prompt rendered from a ```qcard fenced block in a
 * GUIDE. The author supplies a stable id, a prompt, and a worked answer; the
 * learner recalls, reveals, and self-grades. The schedule lives in localStorage
 * (review-store.ts) and resurfaces the card on the /review page when it comes due.
 *
 * Data shape (JSON inside the fence):
 *   { "id": "found-superposition-1", "prompt": "...", "answer": "..." }
 *
 * IMPORTANT: never rename or reuse an `id` — it is the localStorage key, so a
 * changed id silently orphans a learner's progress on that card.
 *
 * Like the other GUIDE widgets this avoids the ESM-only markdown pipeline: a tiny
 * inline formatter handles backtick `code` spans so it stays CommonJS-testable.
 */

interface CardSpec {
  id: string;
  prompt: string;
  answer: string;
}

interface ParsedCard {
  spec?: CardSpec;
  error?: string;
}

function parseCard(source: string): ParsedCard {
  try {
    const data = JSON.parse(source) as Partial<CardSpec>;
    if (typeof data.id !== "string" || !data.id.trim()) {
      throw new Error('card needs a non-empty string "id"');
    }
    if (typeof data.prompt !== "string" || typeof data.answer !== "string") {
      throw new Error('card needs string "prompt" and "answer" fields');
    }
    return { spec: { id: data.id, prompt: data.prompt, answer: data.answer } };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

function renderInline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) => {
    if (part.length >= 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded-chip bg-accent/10 px-1.5 py-0.5 font-mono text-[0.85em] text-accent-dark"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

/** Hydration-safe read of this card's persisted state (null on the server). */
function useCardState(id: string): CardState | null {
  const raw = useSyncExternalStore(
    (cb) => {
      window.addEventListener(PROGRESS_EVENT_NAME, cb);
      return () => window.removeEventListener(PROGRESS_EVENT_NAME, cb);
    },
    () => getCardStateRaw(id),
    () => null
  );
  // parseCardState, not a bare JSON.parse: a corrupt-but-valid-JSON record
  // ({}, truncated, an old schema) must be discarded here exactly as
  // getCardState discards it, or this card and the /review dashboard disagree
  // about the same record and the header prints "reviewed undefined".
  return useMemo(() => parseCardState(raw), [raw]);
}

// The four ratings are four words on one button form. They are choices of
// equal standing, so none is tinted ahead of another.
const RATING_TONE =
  "border-(--bd) text-(--text-primary) hover:border-(--bd-2) hover:bg-(--surface-accent-subtle)";
const RATING_TONES: Record<Rating, string> = {
  again: RATING_TONE,
  hard: RATING_TONE,
  good: RATING_TONE,
  easy: RATING_TONE,
};

const RATING_ORDER: Rating[] = ["again", "hard", "good", "easy"];

export function ReviewCard({ source }: { source: string }) {
  const { t } = useLocale();
  // Inside a lesson chapter this is where the card was met. /review mounts
  // this card with no chapter around it, so nothing is recorded there.
  const locate = useCardLocation();
  const parsed = useMemo(() => parseCard(source), [source]);
  const spec = parsed.spec;
  const state = useCardState(spec?.id ?? "");
  const [revealed, setRevealed] = useState(false);
  // ONE state for one outcome: a grade either advanced the schedule or was a
  // not-due no-op. The previous `CardState | null` + separate boolean pair had
  // to be cross-cleared by hand in the click handler and could not be narrowed,
  // forcing non-null assertions in the render.
  const [outcome, setOutcome] = useState<
    { kind: "graded"; state: CardState } | { kind: "noop" } | null
  >(null);
  // What the learner wrote before revealing. Held here and nowhere else (see
  // AttemptField): not stored, not sent, cleared by a rating.
  const [attempt, setAttempt] = useState("");
  const answerId = useId();

  // Cache the card's content so the /review page can re-render it from the
  // schedule (which is keyed by id only). Runs client-side after mount.
  useEffect(() => {
    if (spec) setCardContent(spec.id, { prompt: spec.prompt, answer: spec.answer, ...locate() });
  }, [spec, locate]);

  if (!spec) {
    return <ErrorCard label="card" message={parsed.error} className="my-8" />;
  }

  // Due-gated like the graded Reps: re-rating a card that is no longer due
  // (already graded this due window) must not advance the schedule — repeated
  // "Good" clicks would otherwise compound the interval toward the 365-day cap.
  const onGrade = (rating: Rating) => {
    const next = gradeCardIfDue(spec.id, rating);
    setOutcome(next ? { kind: "graded", state: next } : { kind: "noop" });
    setRevealed(false);
    setAttempt("");
  };

  // `reps` is the CONSECUTIVE-success streak (review-schedule.ts:21 — reset to
  // 0 on every "Again"), not a lifetime review count. Labelled as the streak it
  // is, and suppressed at 0, so a card the learner just lapsed shows nothing
  // rather than telling a six-review history "reviewed 0×". Hidden after a real
  // grade (the fresh "Next review …" line carries the story), but kept after a
  // not-due no-op, which changed nothing.
  const streak = state !== null && outcome?.kind !== "graded" ? state.reps : 0;

  return (
    <div className={`not-prose my-8 overflow-hidden ${cardShell}`}>
      <div className="flex items-center justify-between gap-3 border-b border-(--bd) px-4 sm:px-5 py-3">
        <EyebrowLabel strong>
          {t("reviewCard.eyebrow")}
        </EyebrowLabel>
        {streak > 0 && (
          <span className="text-xs tabular-nums text-caption">
            {t("reviewCard.inARow", { count: streak }, streak)}
          </span>
        )}
      </div>

      <div className="px-4 py-4 sm:px-5">
        <p id={`${answerId}-prompt`} className="text-[0.95rem] leading-relaxed text-(--ink)">
          {renderInline(spec.prompt)}
        </p>

        {!revealed ? (
          <>
            <AttemptField
              id={`${answerId}-attempt`}
              promptId={`${answerId}-prompt`}
              value={attempt}
              onChange={setAttempt}
            />
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-control border border-accent/30 bg-accent/5 px-3 py-1.5 text-sm font-medium text-accent-dark interactive focus-ring hover:bg-accent/10"
            >
              {t("reviewCard.showAnswer")}
            </button>
          </>
        ) : (
          <>
            <div className="mt-3">
              <AttemptCompare attempt={attempt}>
                <div
                  id={answerId}
                  role="region"
                  aria-label={t("reviewCard.answerLabel")}
                  className={`rounded-control ${REVEAL_PANEL.accent} px-3.5 py-3`}
                >
                  <EyebrowLabel strong className="block mb-1">
                    {t("reviewCard.answerLabel")}
                  </EyebrowLabel>
                  <p className="text-sm leading-relaxed text-(--mut)">
                    {renderInline(spec.answer)}
                  </p>
                </div>
              </AttemptCompare>
            </div>

            <div className="mt-3">
              <span className="block text-[11px] text-caption mb-1.5">
                {t("reviewCard.howWell")}
              </span>
              <div className="flex flex-wrap gap-2">
                {RATING_ORDER.map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => onGrade(rating)}
                    className={`rounded-control border px-3 py-1.5 text-sm font-medium interactive focus-ring ${RATING_TONES[rating]}`}
                  >
                    {t(`reviewCard.${rating}`)}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-caption">{t("attempt.rateNote")}</p>
            </div>
          </>
        )}

        {outcome && (
          <p
            role="status"
            className="mt-3 text-sm text-caption"
          >
            {outcome.kind === "noop"
              ? t("reviewCard.outcomeNoop")
              : t("reviewCard.outcomeScheduled", {
                  phrase: reviewDayPhrase(nextIntervalDays(outcome.state), t),
                })}
          </p>
        )}
      </div>
    </div>
  );
}
