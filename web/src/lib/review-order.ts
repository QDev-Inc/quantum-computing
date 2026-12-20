/**
 * The order /review serves due cards in, and how it pages them.
 *
 * Pure: no storage and no clock. The dashboard reads the store and passes in
 * what each due card needs to be ranked. Nothing here changes a schedule; it
 * decides only which due card is shown before which.
 *
 * 1. URGENCY. A card three days late on a one-day interval is nearer to
 *    forgotten than one three days late on a sixty-day interval, so cards are
 *    ranked by days overdue divided by stability (the interval, in days).
 * 2. INTERLEAVING. Cards from one section are spread out, so the next card is
 *    from another lesson wherever the mix of sections allows it. This is done
 *    within one page's worth of the urgency order at a time, so a card moves
 *    a few places for variety and never from the bottom of the queue to the
 *    top: the most urgent PAGE_SIZE cards are the first page.
 * 3. PAGING. A page is PAGE_SIZE cards. The next page takes cards not yet
 *    served; cards served and left unanswered come back after those.
 */

export const PAGE_SIZE = 15;

export interface DueCard {
  id: string;
  /** Whole days past the due day (0 on the due day). */
  overdueDays: number;
  /** The card's interval in days. */
  stability: number;
  /** The section the card belongs to; "" when no guide carries it. */
  section: string;
}

/** Days overdue per day of interval. A stability below one day counts as one. */
export function urgency(card: Pick<DueCard, "overdueDays" | "stability">): number {
  return Math.max(0, card.overdueDays) / Math.max(1, card.stability);
}

/**
 * Most urgent first. Ties go to the shorter interval (the more fragile
 * memory), then to the id, so the order never depends on storage order.
 */
export function sortByUrgency(cards: readonly DueCard[]): DueCard[] {
  return [...cards].sort(
    (a, b) =>
      urgency(b) - urgency(a) ||
      a.stability - b.stability ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * Spread sections out while keeping to the given order as far as possible.
 *
 * Each step takes the first remaining card whose section differs from the
 * card before it. The one exception keeps the tail from clumping: when one
 * section holds more than half of what remains, it must go now, or two of its
 * cards end up side by side later. Two neighbours share a section only when
 * the mix makes that unavoidable (one section larger than all others plus one).
 * `after` is the section of the card that comes before the first of these.
 */
export function interleaveSections(sorted: readonly DueCard[], after: string | null = null): DueCard[] {
  const remaining = [...sorted];
  const left = new Map<string, number>();
  for (const card of remaining) left.set(card.section, (left.get(card.section) ?? 0) + 1);
  const out: DueCard[] = [];
  let previous: string | null = after;
  while (remaining.length > 0) {
    let crowded: string | null = null;
    for (const [section, count] of left) {
      if (count * 2 > remaining.length) crowded = section;
    }
    let at = -1;
    if (crowded !== null && crowded !== previous) at = remaining.findIndex((c) => c.section === crowded);
    if (at < 0) at = remaining.findIndex((c) => c.section !== previous);
    if (at < 0) at = 0;
    const [card] = remaining.splice(at, 1);
    left.set(card.section, left.get(card.section)! - 1);
    if (left.get(card.section) === 0) left.delete(card.section);
    out.push(card);
    previous = card.section;
  }
  return out;
}

/**
 * The whole queue: by urgency, then interleaved a page's worth at a time.
 * A card stays within the band of `size` cards its urgency puts it in.
 */
export function orderDue(cards: readonly DueCard[], size: number = PAGE_SIZE): string[] {
  const sorted = sortByUrgency(cards);
  const out: DueCard[] = [];
  for (let start = 0; start < sorted.length; start += size) {
    const after = out.length > 0 ? out[out.length - 1].section : null;
    out.push(...interleaveSections(sorted.slice(start, start + size), after));
  }
  return out.map((c) => c.id);
}

/**
 * The page that follows the one on screen, or [] when there is none.
 *
 * `queue` is every card due now, in serving order. `served` is every card put
 * on a page this session, and `onPage` the cards of the page being left.
 * Cards never served come first. Once there are none, the cards served on an
 * earlier page and still due (left unanswered) are served again. The page
 * being left is never served back to itself, so a card is never dropped and
 * never shown twice in a row.
 */
export function nextPage(
  queue: readonly string[],
  served: ReadonlySet<string>,
  onPage: ReadonlySet<string>,
  size: number = PAGE_SIZE,
): string[] {
  const fresh = queue.filter((id) => !served.has(id));
  if (fresh.length > 0) return fresh.slice(0, size);
  return queue.filter((id) => !onPage.has(id)).slice(0, size);
}

/** Seconds one card of each kind takes, roughly. Recall cards are the default. */
const SECONDS: Record<string, number> = {
  challenge: 45,
  debug: 45,
  bloch: 40,
  cost: 30,
  expect: 30,
  predict: 20,
};
const RECALL_SECONDS = 20;

/** About how many minutes a set of cards takes: a whole number, at least 1 when there is a card. */
export function estimateMinutes(kinds: ReadonlyArray<string | undefined>): number {
  if (kinds.length === 0) return 0;
  let seconds = 0;
  for (const kind of kinds) {
    seconds += kind && Object.hasOwn(SECONDS, kind) ? SECONDS[kind] : RECALL_SECONDS;
  }
  return Math.max(1, Math.round(seconds / 60));
}
