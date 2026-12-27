"use client";

import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { getCardStateRaw, PROGRESS_EVENT_NAME, type CardLocation } from "@/lib/review-store";
import { useCardLocation } from "@/lib/chapter-location";
import { parseCardState, type CardState } from "@/lib/review-schedule";
import { fromCard, type MarkedQuestion as Question } from "@/lib/marked-question";
import { parseCard } from "@/lib/card-schema";
// The LEAN import path (./error-card, not ./widget-ui). See its module doc.
import { cardShell, ErrorCard, EyebrowLabel } from "./error-card";
import { MarkedQuestion } from "./marked-question";
import { useLocale } from "@/i18n";
import type { Locale } from "@/i18n/types";

/**
 * A recall card: one marked question in a card of its own, rendered from a
 * ```qcard fenced block (the data shape is in @/lib/card-schema). The schedule
 * lives in localStorage (review-store.ts) and brings the card back on /review.
 *
 * `RecallCard` is the same card for a question already in hand. /review mounts
 * it for a due recall card and for a due quiz question.
 *
 * IMPORTANT: never rename or reuse an `id` — it is the localStorage key, so a
 * changed id silently orphans a learner's progress on that card.
 */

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

export function RecallCard({
  question,
  surface = "lesson",
  lang,
  turn,
  locate,
  onAnswer,
}: {
  question: Question;
  surface?: "lesson" | "review";
  lang: Locale;
  turn?: number;
  locate?: () => CardLocation;
  onAnswer?: (cardId: string, right: boolean) => void;
}) {
  const { t } = useLocale();
  const state = useCardState(question.cardId);
  // The grade given here moves the count, so it is read as it was on arrival.
  const [answered, setAnswered] = useState(false);
  const titleId = `${useId()}-title`;

  // `reps` is the CONSECUTIVE-success streak (reset to 0 by a miss), not a
  // lifetime review count. Labelled as the streak it is, hidden at 0 and once
  // the card has been answered here: the schedule note carries the story then.
  const streak = state !== null && !answered ? state.reps : 0;

  const told = useMemo(
    () => (cardId: string, right: boolean) => {
      setAnswered(true);
      onAnswer?.(cardId, right);
    },
    [onAnswer],
  );

  return (
    <div className={`not-prose my-8 overflow-hidden ${cardShell}`}>
      <div className="flex items-center justify-between gap-3 border-b border-(--bd) px-4 py-3 sm:px-5">
        <EyebrowLabel as="h3" id={titleId} strong>
          {t("reviewCard.eyebrow")}
        </EyebrowLabel>
        {streak > 0 && (
          <span className="text-xs tabular-nums text-caption">
            {t("reviewCard.inARow", { count: streak }, streak)}
          </span>
        )}
      </div>
      <div className="px-4 py-4 sm:px-5">
        <MarkedQuestion
          question={question}
          surface={surface}
          lang={lang}
          titleId={titleId}
          turn={turn}
          locate={locate}
          onAnswer={told}
        />
      </div>
    </div>
  );
}

export function ReviewCard({ source, locale }: { source: string; locale?: Locale }) {
  const { locale: uiLocale } = useLocale();
  // Inside a lesson chapter this is where the card was met.
  const locate = useCardLocation();
  const { question, error } = useMemo(() => {
    const { spec, error } = parseCard(source);
    return { question: spec && fromCard(spec), error };
  }, [source]);
  if (!question) return <ErrorCard label="card" message={error} className="my-8" />;
  return <RecallCard question={question} lang={locale ?? uiLocale} locate={locate} />;
}
