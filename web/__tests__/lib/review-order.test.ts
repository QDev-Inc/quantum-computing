import {
  PAGE_SIZE,
  estimateMinutes,
  interleaveSections,
  nextPage,
  orderDue,
  sortByUrgency,
  urgency,
  type DueCard,
} from "@/lib/review-order";

const card = (id: string, overdueDays: number, stability: number, section = "s"): DueCard => ({
  id,
  overdueDays,
  stability,
  section,
});

/** A small seeded generator, so a failure names a case that can be run again. */
function rng(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

describe("urgency", () => {
  it("is days overdue divided by stability", () => {
    expect(urgency(card("a", 6, 3))).toBe(2);
    expect(urgency(card("a", 3, 60))).toBeCloseTo(0.05);
  });

  it("treats an interval under one day as one day, and an early card as not overdue", () => {
    expect(urgency(card("a", 4, 0))).toBe(4);
    expect(urgency(card("a", -2, 5))).toBe(0);
  });
});

describe("sortByUrgency", () => {
  it("puts the card most overdue for its interval first, whatever order it is given", () => {
    const cards = [card("long", 10, 60), card("short", 3, 1), card("mid", 6, 6), card("today", 0, 1)];
    const want = ["short", "mid", "long", "today"];
    expect(sortByUrgency(cards).map((c) => c.id)).toEqual(want);
    expect(sortByUrgency([...cards].reverse()).map((c) => c.id)).toEqual(want);
  });

  it("breaks a tie by the shorter interval, then by id", () => {
    const cards = [card("b", 0, 6), card("z", 0, 1), card("a", 0, 6), card("c", 2, 2), card("d", 1, 1)];
    expect(sortByUrgency(cards).map((c) => c.id)).toEqual(["d", "c", "z", "a", "b"]);
  });

  it("does not change the list it is given", () => {
    const cards = [card("a", 0, 1), card("b", 5, 1)];
    sortByUrgency(cards);
    expect(cards.map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("interleaveSections", () => {
  const sections = (cards: DueCard[]) => cards.map((c) => c.section).join("");

  it("spreads one section's cards between the others", () => {
    const sorted = [card("a1", 9, 1, "A"), card("a2", 8, 1, "A"), card("a3", 7, 1, "A"), card("b1", 6, 1, "B"), card("b2", 5, 1, "B")];
    expect(sections(interleaveSections(sorted))).toBe("ABABA");
  });

  it("keeps the urgency order where sections already alternate", () => {
    const sorted = [card("a1", 9, 1, "A"), card("b1", 8, 1, "B"), card("c1", 7, 1, "C"), card("a2", 6, 1, "A")];
    expect(interleaveSections(sorted).map((c) => c.id)).toEqual(["a1", "b1", "c1", "a2"]);
  });

  it("holds back the largest section so the tail does not clump", () => {
    // By urgency alone: A B C A A. Taking the crowded section in time: A B A C A.
    const sorted = [card("a1", 9, 1, "A"), card("b1", 8, 1, "B"), card("c1", 7, 1, "C"), card("a2", 6, 1, "A"), card("a3", 5, 1, "A")];
    expect(sections(interleaveSections(sorted))).toBe("ABACA");
  });

  it("keeps every card, once, and puts two of a section side by side only when it must", () => {
    const next = rng(20261220);
    for (let round = 0; round < 300; round++) {
      const n = 1 + Math.floor(next() * 40);
      const kinds = 1 + Math.floor(next() * 5);
      const cards = Array.from({ length: n }, (_, i) =>
        card(`c${i}`, Math.floor(next() * 30), 1 + Math.floor(next() * 60), "ABCDE"[Math.floor(next() * kinds)]),
      );
      const out = interleaveSections(sortByUrgency(cards));
      expect(out.map((c) => c.id).sort()).toEqual(cards.map((c) => c.id).sort());
      const counts = new Map<string, number>();
      for (const c of cards) counts.set(c.section, (counts.get(c.section) ?? 0) + 1);
      const largest = Math.max(...counts.values());
      const avoidable = largest <= Math.ceil(n / 2);
      const clumps = out.filter((c, i) => i > 0 && out[i - 1].section === c.section).length;
      if (avoidable) expect({ round, clumps }).toEqual({ round, clumps: 0 });
      // Unavoidable clumps are no more than the surplus of the largest section.
      else expect(clumps).toBe(largest - (n - largest) - 1);
    }
  });
});

describe("nextPage", () => {
  const queue = Array.from({ length: 45 }, (_, i) => `c${String(i).padStart(2, "0")}`);

  it("serves a backlog a page at a time, each card once, none dropped", () => {
    const served = new Set<string>();
    let page = queue.slice(0, PAGE_SIZE);
    const pages: string[][] = [];
    let due = [...queue];
    while (page.length > 0) {
      pages.push(page);
      for (const id of page) served.add(id);
      // The learner answers the whole page: none of it is due any more.
      due = due.filter((id) => !page.includes(id));
      page = nextPage(due, served, new Set(page));
    }
    expect(pages.map((p) => p.length)).toEqual([15, 15, 15]);
    expect(pages.flat()).toEqual(queue);
    expect(new Set(pages.flat()).size).toBe(45);
  });

  it("brings back a card left unanswered, after every card not yet served, and once", () => {
    const served = new Set<string>();
    let page = queue.slice(0, PAGE_SIZE);
    let due = [...queue];
    const shown: string[] = [];
    const skipped = new Set(["c01", "c07", "c20"]);
    let pass = 0;
    while (page.length > 0 && pass++ < 10) {
      shown.push(...page);
      for (const id of page) served.add(id);
      // Skipped cards are answered the second time they are shown.
      due = due.filter((id) => !page.includes(id) || (skipped.has(id) && shown.filter((s) => s === id).length < 2));
      page = nextPage(due, served, new Set(page));
    }
    expect(due).toEqual([]);
    // Everything was shown; the three skipped cards twice, last, in queue order.
    expect(shown.slice(0, 45)).toEqual(queue);
    expect(shown.slice(45)).toEqual(["c01", "c07", "c20"]);
  });

  it("never serves the page on screen back to itself", () => {
    const page = new Set(queue.slice(0, 15));
    // Nothing else is due and the page is unanswered: there is no next page.
    expect(nextPage(queue.slice(0, 15), page, page)).toEqual([]);
  });

  it("serves a short last page", () => {
    const served = new Set(queue.slice(0, 30));
    expect(nextPage(queue.slice(30, 37), served, new Set(queue.slice(15, 30)))).toEqual(queue.slice(30, 37));
  });
});

describe("orderDue", () => {
  it("ranks by urgency and then interleaves", () => {
    const cards = [card("a1", 9, 1, "A"), card("a2", 8, 1, "A"), card("b1", 1, 30, "B"), card("a3", 7, 1, "A"), card("b2", 0, 1, "B")];
    expect(orderDue(cards)).toEqual(["a1", "b1", "a2", "b2", "a3"]);
  });

  it("keeps the most urgent page's worth on the first page, however the sections fall", () => {
    // A learner who studies a section at a time: fourteen cards 30 days late
    // on a one-day interval, and six due today on a sixty-day interval.
    const urgent = Array.from({ length: 14 }, (_, i) => card(`a${String(i).padStart(2, "0")}`, 30, 1, "A"));
    const calm = Array.from({ length: 6 }, (_, i) => card(`b${i}`, 0, 60, "B"));
    const order = orderDue([...calm, ...urgent]);
    const first = order.slice(0, PAGE_SIZE);
    for (const c of urgent) expect(first).toContain(c.id);
    expect(first.filter((id) => id.startsWith("b"))).toHaveLength(1);
    expect(order.slice(PAGE_SIZE).every((id) => id.startsWith("b"))).toBe(true);
  });

  it("never moves a card out of the page its urgency puts it on, and keeps every card once", () => {
    const next = rng(1220);
    for (let round = 0; round < 200; round++) {
      const n = 1 + Math.floor(next() * 60);
      const cards = Array.from({ length: n }, (_, i) =>
        card(`c${i}`, Math.floor(next() * 30), 1 + Math.floor(next() * 60), "ABCD"[Math.floor(next() * 4)]),
      );
      const sorted = sortByUrgency(cards).map((c) => c.id);
      const order = orderDue(cards);
      expect([...order].sort()).toEqual([...sorted].sort());
      for (let start = 0; start < n; start += PAGE_SIZE) {
        expect({ round, page: [...order.slice(start, start + PAGE_SIZE)].sort() }).toEqual({
          round,
          page: [...sorted.slice(start, start + PAGE_SIZE)].sort(),
        });
      }
    }
  });

  it("starts a page with another section than the one the page before ended on", () => {
    const page = [card("a1", 9, 1, "A"), card("b1", 8, 1, "B"), card("a2", 7, 1, "A")];
    expect(interleaveSections(page, "A").map((c) => c.id)).toEqual(["b1", "a1", "a2"]);
    expect(interleaveSections(page, "B").map((c) => c.id)).toEqual(["a1", "b1", "a2"]);
    // Two pages of two: by urgency A A | A B, served A A | B A.
    const cards = [card("a1", 9, 1, "A"), card("a2", 8, 1, "A"), card("a3", 7, 1, "A"), card("b1", 6, 1, "B")];
    expect(orderDue(cards, 2)).toEqual(["a1", "a2", "b1", "a3"]);
  });
});

describe("estimateMinutes", () => {
  it("is zero for nothing and at least one minute for a card", () => {
    expect(estimateMinutes([])).toBe(0);
    expect(estimateMinutes([undefined])).toBe(1);
  });

  it("allows longer for a circuit than for a recall card", () => {
    expect(estimateMinutes(Array(15).fill(undefined))).toBe(5);
    expect(estimateMinutes(Array(15).fill("challenge"))).toBe(11);
    // A kind it does not know (stored data) is timed as a recall card.
    expect(estimateMinutes(Array(15).fill("constructor"))).toBe(5);
  });
});
