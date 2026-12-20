/**
 * The due cards in the order /review serves them: the store and the clock
 * joined to the pure ordering in review-order.ts.
 *
 * Apart from review-store on purpose. That module rides in every page's nav
 * badge; this one pulls in the check map, which only /review needs here.
 */

import { epochDay } from "./review-schedule";
import { dueCardIds, getCardState } from "./review-store";
import { sectionOfCard } from "./check-map";
import { orderDue, type DueCard } from "./review-order";

/** Every due card id: most overdue for its interval first, sections interleaved. */
export function dueQueue(nowMs: number = Date.now()): string[] {
  const today = epochDay(nowMs);
  const cards: DueCard[] = [];
  for (const id of dueCardIds(nowMs)) {
    const state = getCardState(id);
    if (!state) continue;
    cards.push({
      id,
      overdueDays: today - state.dueEpochDay,
      stability: state.stability,
      section: sectionOfCard(id),
    });
  }
  return orderDue(cards);
}
