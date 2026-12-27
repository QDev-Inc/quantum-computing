"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  getAllCardIds,
  getCardContent,
  getCardState,
  cardKind,
  isRecallCard,
  lessonHref,
  subscribe,
  kindLabel as labelForKind,
  type CardContent,
  type CardLocation,
  type RepKind,
} from "@/lib/review-store";
import {
  fetchQuestion,
  rightAnswers,
  storedQuestion,
  type FetchedQuestion,
  type MarkedQuestion,
} from "@/lib/marked-question";
import { sectionOfCard } from "@/lib/check-map";
import { markPeeked } from "@/lib/review-peek";
import { dueQueue } from "@/lib/review-queue";
import { PAGE_SIZE, estimateMinutes, nextPage } from "@/lib/review-order";
// The lean primitives module, not ./widget-ui — this route's own chunk has no
// use for the math kernel, the Dirac readout or CopyButton.
import { CheckIcon, REVEAL_PANEL, VerdictBadge, cardShell } from "@/components/quantum/error-card";
import { RecallCard } from "@/components/quantum/review-card";
import { renderInline } from "@/components/quantum/inline-code";
import { NextLessonLink } from "@/components/next-lesson-link";
import { useNextDue } from "@/hooks/use-next-step";
import { reviewReminderFilename, reviewReminderHref } from "@/lib/review-reminder";
import { SITE_URL } from "@/lib/site";
import { localeCode, useLocale } from "@/i18n";

/**
 * The /review surface: resurfaces every card whose schedule has come due,
 * across all sections, in one place. State is read through useSyncExternalStore
 * so the static export prerenders the empty shell and the list hydrates from
 * localStorage on the client.
 *
 * Graded Reps whose content cached a `kind` + raw
 * fence `source` are re-mounted as their LIVE widgets — a due review is a
 * genuine re-attempt, objectively graded through each widget's own
 * gradeCardIfDue (the card is due by construction, so the solve advances the
 * schedule). A quiz question or a recall card is asked again as the same
 * marked question, from the check its card kept. One cached before questions
 * were marked kept none: its question is fetched from review-questions.json
 * (RecallReview). Where a card cannot be asked at all, it shows its prompt and
 * a link to the lesson. Nothing here asks a learner to mark their own answer.
 *
 * The session ROSTER is sticky: grading a card removes it from the due list
 * but keeps it mounted (marked "Reviewed") instead of vanishing mid-read —
 * otherwise a predict Rep would unmount at the exact moment it reveals its
 * outcome. Each entry carries a GENERATION: if a rostered card comes due
 * again while still mounted (a tab left open past the UTC day boundary), its
 * generation bumps and the changed key remounts the widget fresh, so the new
 * due window gets a genuine re-attempt instead of a spent, locked widget.
 *
 * A card that LAPSED in this session (graded "again": a missed question or
 * prediction, "I don't know", a solve after looking at the answer) is counted apart.
 * The banner then says how many are left to revisit, on a dashed rule and
 * without a check; the card links back to the chapter it came from where one
 * was recorded; and a practice copy of it is appended to the end of the
 * session. That copy is the same widget on a card that is no longer due, so
 * its grade is a no-op (gradeCardIfDue): it cannot change the schedule.
 *
 * A BACKLOG is served a page at a time (review-order.ts). The due cards are
 * ordered by how overdue each is for its interval, with sections interleaved,
 * and the page holds PAGE_SIZE of them. "Next" replaces the page with the
 * cards not yet served; a card left unanswered comes back after those. The
 * roster still holds every card served this session, so a lapse on an earlier
 * page is counted, and practised, when the session ends.
 *
 * The snapshot is a single string ("dueIds|total") so it is a stable value-equal
 * value for React's snapshot check — returning an object would churn identity.
 */

// Lazy like widget-fence.tsx: each live widget stays in its own chunk and only
// loads when a card of its kind is actually on the roster.
function liveSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="my-8 min-h-[240px] animate-pulse rounded-card glass motion-reduce:animate-none"
    />
  );
}

/**
 * A Rep widget as this surface consumes it. All six accept the optional
 * `surface` prop, so the registry can hold them directly — the six one-line
 * wrapper components that existed only to pin surface="review" are gone, and
 * the single call site passes it instead.
 */
type SourceWidget = ComponentType<{
  source: string;
  surface?: "lesson" | "review";
}>;

/** widget-fence.tsx's lazyWidget, minus the skeleton-height parameter. */
function liveWidget(
  factory: () => Promise<{ default: SourceWidget }>,
): SourceWidget {
  return dynamic(factory, { ssr: false, loading: liveSkeleton });
}

// Each live widget is mounted surface="review": the challenge suppresses its
// persistent solved-once-ever badge (this surface asks for a fresh attempt)
// and the schedule notes read "Reviewed — next review in N days".
const LIVE_WIDGETS: Record<RepKind, SourceWidget> = {
  challenge: liveWidget(() => import("@/components/quantum/challenge").then((m) => ({ default: m.Challenge }))),
  predict: liveWidget(() => import("@/components/quantum/predict-widget").then((m) => ({ default: m.PredictWidget }))),
  bloch: liveWidget(() => import("@/components/quantum/bloch-target-widget").then((m) => ({ default: m.BlochTargetWidget }))),
  cost: liveWidget(() => import("@/components/quantum/cost-estimate-widget").then((m) => ({ default: m.CostEstimateWidget }))),
  debug: liveWidget(() => import("@/components/quantum/debug-circuit-widget").then((m) => ({ default: m.DebugCircuitWidget }))),
  expect: liveWidget(() => import("@/components/quantum/expectation-widget").then((m) => ({ default: m.ExpectationWidget }))),
};

/**
 * Resolve a stored `kind` to its live widget. OWN-PROPERTY membership, not a
 * raw index: `kind` is an unchecked cast out of localStorage (and the sync
 * backend), so `LIVE_WIDGETS["constructor"]` would resolve through the
 * prototype chain to `Object` — a truthy "component" React then invokes,
 * throwing "Objects are not valid as a React child" and taking out the whole
 * /review route (src/app carries no error boundary). The documented
 * "a corrupt kind shows the prompt and a link" guarantee lives here.
 */
function liveWidgetFor(kind: string | undefined): SourceWidget | undefined {
  return kind && Object.hasOwn(LIVE_WIDGETS, kind) ? LIVE_WIDGETS[kind as RepKind] : undefined;
}

/** A card /review cannot ask: its prompt and the way to its lesson, and no marking. */
function UnaskedCard({ id, content }: { id: string; content: CardContent }) {
  const { t } = useLocale();
  const section = sectionOfCard(id);
  const href = lessonHref(content.href) ?? (section ? `/learn/${section}` : null);
  return (
    <div data-unasked className={`not-prose my-8 px-4 py-4 sm:px-5 ${cardShell}`}>
      <p className="text-[0.95rem] leading-relaxed text-(--ink) [overflow-wrap:anywhere]">{renderInline(content.prompt)}</p>
      <p className="mt-3 text-sm text-caption">{t("review.cannotAsk")}</p>
      {href && (
        <p className="mt-2 text-sm">
          <Link href={href} className="text-action focus-ring">
            {t("review.openLesson")}
          </Link>
        </p>
      )}
    </div>
  );
}

/**
 * A due quiz question or recall card. The question comes from the card when it
 * kept one in the reader's language, and from review-questions.json when it did
 * not. Once answered it stays the question that was answered, whatever the
 * language does. `turn` is read once: grading moves the count it comes from.
 */
function RecallReview({ id, content, practice }: { id: string; content: CardContent; practice: boolean }) {
  const { locale } = useLocale();
  const [turn] = useState(() => {
    const state = getCardState(id);
    return state ? 1 + state.reps + 1000 * state.lapses : 1;
  });
  const [stored] = useState(() => storedQuestion(id, content));
  const [fetched, setFetched] = useState<{ locale: string; found: FetchedQuestion | null } | null>(null);
  const [asked, setAsked] = useState<{ question: MarkedQuestion; lang: typeof locale; where: CardLocation } | null>(null);

  const own = stored?.lang === locale;
  const known = own || asked !== null || fetched?.locale === locale;
  useEffect(() => {
    if (known) return;
    let live = true;
    void fetchQuestion(id, locale).then((found) => {
      if (live) setFetched({ locale, found });
    });
    return () => {
      live = false;
    };
  }, [known, id, locale]);

  const current = useMemo(() => {
    const found = fetched?.locale === locale ? fetched.found : null;
    if (!own && found) {
      return { question: found.question, lang: locale, where: { href: found.href, chapter: found.chapter } };
    }
    return stored && (own || fetched?.locale === locale)
      ? { question: stored.question, lang: stored.lang, where: {} }
      : null;
  }, [own, stored, fetched, locale]);
  const shown = asked ?? current;
  // The chapter that came with a fetched question is kept with the card.
  const where = shown?.where;
  const locate = useMemo(() => () => where ?? {}, [where]);
  const onAnswer = useMemo(() => () => setAsked((prev) => prev ?? current), [current]);

  if (!shown) return known ? <UnaskedCard id={id} content={content} /> : liveSkeleton();
  return (
    <>
      <RecallCard
        key={shown.lang}
        question={shown.question}
        lang={shown.lang}
        surface="review"
        turn={turn}
        locate={locate}
        onAnswer={onAnswer}
      />
      {!practice && !asked && <StuckAnswer id={id} stored={content} />}
    </>
  );
}

/** What "Stuck? Show a correct answer" shows: for a marked question, each right answer and then why. */
function shownAnswer(id: string, content: CardContent): string[] {
  const marked = storedQuestion(id, content);
  return marked ? [...rightAnswers(marked.question.check), content.answer] : [content.answer];
}

interface RosterEntry {
  id: string;
  /** Bumps when the card RE-enters the due list while rostered — the changed key remounts the widget fresh. */
  gen: number;
  /**
   * The card's lifetime lapse count when it joined the roster (or came due
   * again). A higher count once it is no longer due means this session's
   * grade was a lapse.
   */
  lapses: number;
}

const lapsesOf = (id: string): number => getCardState(id)?.lapses ?? 0;

/** A hollow square: the mark of something not yet done (an unread chapter, a practice copy). */
function HollowSquare() {
  return (
    <span
      aria-hidden="true"
      data-practice-mark
      className="inline-block size-2 shrink-0 border border-(--text-primary) bg-transparent"
    />
  );
}

interface RosterState {
  /** The snapshot string these entries were derived from (also encodes the previous due set). */
  key: string;
  /** Every card served this session, in serving order. */
  entries: RosterEntry[];
  /** Where the page on screen starts in `entries`. */
  pageStart: number;
  /**
   * How many times "Next" has been pressed. A page of cards served again can
   * start where the page before it did, so this, not `pageStart`, is what
   * says the page turned.
   */
  turn: number;
}

/** The due ids arrive already in serving order (review-queue). */
function snapshot(): string {
  return `${dueQueue().join(",")}|${getAllCardIds().length}`;
}

/** The decoder for `snapshot()`, kept adjacent to it so the pair reads as one. */
function parseSnapshot(key: string): { dueIds: string[]; total: number } {
  const [dueStr, totalStr] = key.split("|");
  return {
    dueIds: dueStr ? dueStr.split(",") : [],
    total: Number(totalStr) || 0,
  };
}

/**
 * "Stuck? Show a correct answer", under a live re-attempt.
 *
 * The answer is read from the card's stored content WHEN THE PANEL OPENS, not
 * from what the dashboard read as it rendered. The live widget above rewrites
 * that content as it mounts, in the reader's current language, and that write
 * lands after the dashboard's own read. A learner who graded a lesson in
 * English and then switched to Spanish used to get the English answer under a
 * Spanish page on the first visit, and the Spanish one from the second.
 *
 * Opening it marks the card for this due window (review-peek): a later solve,
 * here, after a reload or on the lesson page, is graded "again", since the
 * answer was on screen. Closing the panel does not un-see it.
 */
function StuckAnswer({ id, stored }: { id: string; stored: CardContent }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  // Read while open, so a language switch with the panel open re-reads too.
  const answer = open ? shownAnswer(id, getCardContent(id) ?? stored) : null;
  return (
    <details
      className="pt-2 text-xs"
      onToggle={(e) => {
        const next = e.currentTarget.open;
        if (next) markPeeked(id);
        setOpen(next);
      }}
    >
      {/* py-1 (not the bare px-1 this had) clears WCAG 2.5.8's
          24px target: 16px line-box + 2 x 4px. */}
      <summary className="inline-flex cursor-pointer rounded-control px-1 py-1 text-caption focus-ring">
        {t("review.stuckSummary")}
      </summary>
      {answer?.map((line, i) => (
        <p key={i} className={`mt-1 px-1 text-sm text-caption ${isRecallCard(id) ? "" : "font-mono"}`}>
          {renderInline(line)}
        </p>
      ))}
    </details>
  );
}

/**
 * What to do when nothing is due: the day the next cards are, a reminder for
 * that day in the learner's own calendar (review email needs a server this
 * site does not have), and the lesson to go on with. The date is the UTC day
 * the schedule counts in, so by that date everywhere the cards are waiting.
 */
function WhatNext() {
  const { t, locale } = useLocale();
  const next = useNextDue();
  const date = next
    ? new Intl.DateTimeFormat(localeCode(locale), {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }).format(next.day * 86_400_000)
    : "";
  return (
    <div data-review-next className="mt-3 flex flex-col items-start gap-3">
      {next && (
        <p className="text-sm text-(--text-primary)">
          {t("review.nextDue", { date, count: next.count }, next.count)}
        </p>
      )}
      <NextLessonLink />
      {next && <ReminderLink next={next} />}
    </div>
  );
}

/** The .ics file as an ordinary download link: its whole content is in the address. */
function ReminderLink({ next }: { next: { day: number; count: number } }) {
  const { t } = useLocale();
  // Stamped once, when the link appears; the event itself is set by the day.
  const [now] = useState(() => Date.now());
  const href = reviewReminderHref(
    {
      day: next.day,
      title: t("review.reminderTitle"),
      description: t("review.reminderBody", { count: next.count }, next.count),
      url: `${SITE_URL}/review`,
    },
    now,
  );
  return (
    <a href={href} download={reviewReminderFilename(next.day)} className="text-action focus-ring rounded-xs">
      {t("review.addReminder")}
    </a>
  );
}

export function ReviewDashboard() {
  const { t } = useLocale();
  const snap = useSyncExternalStore(subscribe, snapshot, () => "|0");

  const { dueIds, total } = useMemo(() => parseSnapshot(snap), [snap]);

  // Session-sticky roster, advanced with the guarded adjust-state-during-render
  // pattern (not an effect) so a just-graded card never flashes out before
  // paint. Runs once per snapshot change; `entries` renders this same pass.
  const [roster, setRoster] = useState<RosterState>({ key: "|0", entries: [], pageStart: 0, turn: 0 });
  // The cards that can be drawn, in serving order. A due card whose content
  // is missing is never put on a page (see `items` below).
  const queue = dueIds.filter((id) => getCardContent(id) !== null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  // A new page starts at its top: focus goes to the line that says what is
  // on it, and the page follows. Nothing slides. Keyed on the turn count, so
  // it runs for every press of "Next", and not on the first render.
  useEffect(() => {
    if (roster.turn === 0) return;
    const line = statusRef.current;
    line?.focus({ preventScroll: true });
    line?.scrollIntoView?.({ block: "start" });
  }, [roster.turn]);
  // Forgotten cards whose answered original the learner has opened again
  // (see `collapsed` below).
  const [reopened, setReopened] = useState<ReadonlySet<string>>(new Set());
  // An original folds away as the session ends, which can be the moment its
  // own button was pressed. Focus must not fall to <body> with it: it moves to
  // the control that opens the card again, in the same list item.
  useLayoutEffect(() => {
    const active = document.activeElement;
    const folded = active?.closest?.("[data-answered-body][hidden]");
    if (!folded) return;
    folded.parentElement?.querySelector<HTMLElement>("[data-answered-toggle]")?.focus();
  });
  let entries = roster.entries;
  if (roster.key !== snap) {
    const dueSet = new Set(dueIds);
    const prevDueSet = new Set(parseSnapshot(roster.key).dueIds);
    // A rostered card re-entering the due list gets a new generation (fresh mount).
    entries = roster.entries.map((e) =>
      dueSet.has(e.id) && !prevDueSet.has(e.id)
        ? { id: e.id, gen: e.gen + 1, lapses: lapsesOf(e.id) }
        : e,
    );
    // The page fills up to its size and no further: a card that comes due
    // while there is room joins it, and a backlog waits for "Next".
    const known = new Set(entries.map((e) => e.id));
    const room = Math.max(0, PAGE_SIZE - (entries.length - roster.pageStart));
    const fresh = queue
      .filter((id) => !known.has(id))
      .slice(0, room)
      .map((id) => ({ id, gen: 0, lapses: lapsesOf(id) }));
    if (fresh.length > 0) entries = [...entries, ...fresh];
    setRoster({ key: snap, entries, pageStart: roster.pageStart, turn: roster.turn });
  }

  const dueSet = new Set(dueIds);
  // Resolve content ONCE, here, so every downstream consumer agrees on what the
  // roster is. A due card whose content cache is missing (a failed/evicted
  // setCardContent, or a corrupt record) used to stay in `entries` and render
  // nothing — the "i / N" counter and its sr-only twin then skipped a number,
  // and a roster of only such cards drew a blank page under a "3 due now"
  // header with no empty state at all, because that state gated on
  // entries.length. Dropping them here restores the honest "Nothing due" copy.
  const served = entries.flatMap(({ id, gen, lapses }, at) => {
    const content = getCardContent(id);
    if (!content) return [];
    // Lapsed in this session: graded (no longer due) and its lapse count rose.
    const lapsed = !dueSet.has(id) && lapsesOf(id) > lapses;
    return [{ id, gen, content, lapsed, onPage: at >= roster.pageStart }];
  });
  // The page on screen. Lapses are counted across the whole session.
  const items = served.filter((item) => item.onPage);
  const sessionComplete = served.length > 0 && dueIds.length === 0;
  const lapsedItems = served.filter((item) => item.lapsed);

  const pageIds = new Set(items.map((item) => item.id));
  const dueOnPage = items.filter((item) => dueSet.has(item.id));
  const upcoming = nextPage(queue, new Set(entries.map((e) => e.id)), pageIds);
  const minutes = estimateMinutes(
    dueOnPage.map((item) => (item.content.source ? item.content.kind : undefined)),
  );
  const turnPage = () => {
    // A card served before and left unanswered moves to the new page, as a
    // fresh mount; it keeps the lapse count it was first served with.
    const moving = new Set(upcoming);
    const kept = entries.filter((e) => !moving.has(e.id));
    const added = upcoming.map((id) => {
      const before = entries.find((e) => e.id === id);
      return before ? { ...before, gen: before.gen + 1 } : { id, gen: 0, lapses: lapsesOf(id) };
    });
    setRoster({ key: snap, entries: [...kept, ...added], pageStart: kept.length, turn: roster.turn + 1 });
  };

  /**
   * The way back to the chapter that taught a forgotten card, where one was
   * recorded (content cached before locations existed has none). The href is
   * checked: it is stored data.
   */
  const rereadLink = (content: (typeof items)[number]["content"]) => {
    const href = lessonHref(content.href);
    if (!href) return null;
    return (
      <p className="mt-2 px-1 text-sm">
        <Link href={href} data-reread className="text-action focus-ring">
          {content.chapter ? t("review.reread", { chapter: content.chapter }) : t("review.rereadLesson")}
        </Link>
      </p>
    );
  };

  /** The card as /review mounts it, for a fresh marked attempt. */
  const renderCard = (id: string, content: (typeof items)[number]["content"], practice = false) => {
    if (isRecallCard(id)) return <RecallReview id={id} content={content} practice={practice} />;
    // A corrupt or unknown stored kind has no widget: see liveWidgetFor for
    // why the membership test is own-property only.
    const Live = content.source ? liveWidgetFor(content.kind) : undefined;
    return Live ? (
      <Live source={content.source!} surface="review" />
    ) : (
      <UnaskedCard id={id} content={content} />
    );
  };

  return (
    <div className="max-w-3xl px-5 md:px-8 py-16">
      <div className="mb-10">
        <p className="eyebrow mb-3">
          {t("review.eyebrow")}
        </p>
        <h1 className="font-display text-display-xl tracking-tight text-(--ink)">
          {t("review.heading")}
        </h1>
        <p className="mt-4 text-lg text-caption leading-relaxed">
          {t("review.body")}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-sm tabular-nums text-caption">
          <span className="font-medium text-(--mut)">
            {t("review.dueCount", { count: dueIds.length }, dueIds.length)}
          </span>
          {/* Decorative separator: tokenized (it was the tree's only
              text-gray-300/700 pair, invisible to a token retune) and hidden
              from AT, which read "3 due now slash 12 cards tracked". */}
          <span aria-hidden="true" className="text-caption opacity-50">
            /
          </span>
          <span className="font-medium text-(--mut)">
            {t("review.trackedCount", { count: total }, total)}
          </span>
        </div>
        {/* What this page holds, and about how long it takes. With more due
            than the page shows, it says so. No scroll margin of its own: the
            root's scroll-padding already clears the nav. */}
        {(dueOnPage.length > 0 || upcoming.length > 0) && (
          <p
            ref={statusRef}
            tabIndex={-1}
            data-review-page
            className="mt-2 font-mono text-sm tabular-nums text-caption outline-none"
          >
            {upcoming.length === 0
              ? t("review.aboutMinutes", { minutes })
              : dueOnPage.length === 0
                ? t("review.pageDone", { due: dueIds.length })
                : t("review.pageStatus", { due: dueIds.length, shown: dueOnPage.length, minutes })}
          </p>
        )}
      </div>

      {sessionComplete &&
        (lapsedItems.length > 0 ? (
          // Something was forgotten: no check, and the dashed rule a miss
          // wears everywhere else. The count is the cards to come back to.
          <div
            role="status"
            data-session="revisit"
            className={`mb-8 rounded-control px-4 py-3 ${REVEAL_PANEL.warm}`}
          >
            <p className="text-sm font-medium text-(--text-primary)">
              {t("review.sessionRevisitTitle", { count: lapsedItems.length }, lapsedItems.length)}
            </p>
            <p className="mt-1 text-xs text-caption">{t("review.sessionRevisitSub")}</p>
          </div>
        ) : (
          <div
            role="status"
            data-session="complete"
            className="mb-8 rounded-card border border-accent/30 bg-accent/5 px-4 py-3"
          >
            <p className="inline-flex items-center gap-2 text-sm font-medium text-accent-dark">
              <CheckIcon size="h-3 w-3" />
              {t("review.sessionCompleteTitle")}
            </p>
          </div>
        ))}
      {/* Outside the status region: links in it would be read out as news. */}
      {sessionComplete && (
        <div className="mb-8">
          <WhatNext />
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-card glass px-6 py-12">
          <p className="text-base font-medium text-(--text-primary)">
            {total === 0 ? t("review.emptyNoCards") : t("review.emptyUpToDate")}
          </p>
          {total === 0 && (
            <p className="mt-2 text-sm text-caption">{t("review.emptyNoCardsHint")}</p>
          )}
          <WhatNext />
        </div>
      ) : (
        <ul role="list" className="m-0 list-none p-0">
          {items.map(({ id, gen, content, lapsed }, i) => {
            const Live = content.source && !isRecallCard(id) ? liveWidgetFor(content.kind) : undefined;
            const kindName = labelForKind(isRecallCard(id) ? "recall" : cardKind(id, content.kind), t);
            const done = !dueSet.has(id);
            const entryKey = `${id}:${gen}`;
            // Once the practice copies are on the page, a forgotten card's
            // original folds to its header, chip and Re-read link. It still
            // shows the answer (a revealed prediction, a solved circuit), and
            // a copy answered by reading the card above it would report a
            // recall that did not happen. It stays mounted, so opening it
            // again shows the card exactly as it was left.
            const foldable = sessionComplete && lapsed;
            const collapsed = foldable && !reopened.has(id);
            const bodyId = `answered-${i}`;
            return (
              <li key={entryKey} className="mt-10 first:mt-0">
                <span className="sr-only">
                  {t("review.itemSr", {
                    i: i + 1,
                    n: items.length,
                    kind: kindName,
                    done: lapsed
                      ? t("review.itemRevisitSuffix")
                      : done
                        ? t("review.itemReviewedSuffix")
                        : "",
                  })}
                </span>
                <div
                  aria-hidden="true"
                  className="eyebrow eyebrow-mut mb-2 flex items-center justify-between"
                >
                  <span className="text-caption tabular-nums">
                    {i + 1} / {items.length} · {kindName}
                  </span>
                  {lapsed ? (
                    // Graded, and forgotten: the dashed chip a miss wears, no check.
                    <VerdictBadge tone="warm" size="xs">
                      {t("review.revisitLabel")}
                    </VerdictBadge>
                  ) : done ? (
                    <VerdictBadge tone="accent" size="xs">
                      {t("review.reviewedLabel")}
                    </VerdictBadge>
                  ) : (
                    <span className="rounded-chip border border-(--bd) bg-(--field) px-2 py-0.5 text-caption">
                      {t("review.dueLabel")}
                    </span>
                  )}
                </div>
                {/* The widgets carry their own vertical margins for lesson flow;
                    the roster owns spacing here, so neutralize them.

                    No group opacity on the graded branch: this roster is sticky
                    precisely so the learner can READ the outcome after grading,
                    and a wrapper opacity composites the card's TEXT too, taking
                    .text-caption and the accent schedule line under the 4.5:1 AA
                    floor in both themes (and invisibly to the class-scanning
                    contrast guards). The "Reviewed" badge above already carries
                    the done-ness signal unambiguously. */}
                {foldable && (
                  <button
                    type="button"
                    data-answered-toggle
                    aria-expanded={!collapsed}
                    aria-controls={bodyId}
                    onClick={() =>
                      setReopened((prev) => {
                        const next = new Set(prev);
                        if (next.has(id)) next.delete(id);
                        else next.add(id);
                        return next;
                      })
                    }
                    className="mb-2 rounded-control px-1 py-1 text-sm text-action focus-ring"
                  >
                    {collapsed ? t("review.showAnswered") : t("review.hideAnswered")}
                  </button>
                )}
                <div id={bodyId} data-answered-body hidden={collapsed} className="[&>*]:my-0">
                  {renderCard(id, content)}
                </div>
                {/* A forgotten card points back to the chapter that taught it. */}
                {lapsed && rereadLink(content)}
                {/* Failure remediation for live re-attempts: the recall answer is
                    already cached — a stuck learner should not be dead-ended.
                    Opening it marks the card for this due window (review-peek):
                    a later solve, here, after a reload or on the lesson page, is
                    graded "again", since the answer was on screen. Closing the
                    panel does not un-see it. A marked question carries its
                    own (RecallReview), once it has a question to show. */}
                {Live && !done && <StuckAnswer id={id} stored={content} />}
              </li>
            );
          })}
          {/* Practice copies, once every due card is reviewed. Each is the
              same card mounted again under a new key. Its card is not due,
              so nothing it grades reaches the schedule. */}
          {sessionComplete &&
            lapsedItems.map(({ id, gen, content, onPage }) => (
              <li key={`${id}:${gen}:practice`} data-practice={id} className="mt-10">
                <p className="eyebrow eyebrow-mut mb-2 flex items-center gap-2">
                  <HollowSquare />
                  <span className="text-caption">{t("review.tryAgain")}</span>
                </p>
                <div className="[&>*]:my-0">{renderCard(id, content, true)}</div>
                {/* The original of a card forgotten on an earlier page is not
                    on this one, so its way back to the chapter goes here. */}
                {!onPage && rereadLink(content)}
              </li>
            ))}
        </ul>
      )}

      {upcoming.length > 0 && (
        <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-(--border-hairline) pt-6">
          <button
            type="button"
            data-next-page
            onClick={turnPage}
            className="rounded-xs bg-(--accent) px-4 py-2.5 text-sm font-medium text-(--text-on-accent) hover:bg-(--accent-hover) interactive focus-ring"
          >
            {t("review.nextPage", { count: upcoming.length }, upcoming.length)}
          </button>
          {dueOnPage.length > 0 && (
            <span className="text-sm text-caption">{t("review.nextPageNote")}</span>
          )}
        </div>
      )}
    </div>
  );
}
