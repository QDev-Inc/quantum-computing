/**
 * @jest-environment jsdom
 */
import { dueQueue } from "@/lib/review-queue";
import { dueCardIds } from "@/lib/review-store";
import { sectionCheckIds } from "@/lib/check-map";
import { getManifestSections } from "@/lib/manifest";

const DAY = 86_400_000;
const NOW = 20_000 * DAY;

function seed(id: string, overdue: number, stability: number) {
  localStorage.setItem(
    `qc:card:${id}`,
    JSON.stringify({ reps: 2, lapses: 0, stability, difficulty: 5, dueEpochDay: 20_000 - overdue, lastEpochDay: 19_000 }),
  );
}

beforeEach(() => localStorage.clear());

describe("dueQueue", () => {
  it("holds exactly the due cards, whatever order storage lists them in", () => {
    seed("z", 1, 1);
    seed("a", 5, 1);
    seed("not-due", -3, 1);
    localStorage.setItem("qc:card:broken", "{}");
    expect(dueQueue(NOW)).toEqual(["a", "z"]);
    expect([...dueQueue(NOW)].sort()).toEqual([...dueCardIds(NOW)].sort());
  });

  it("ranks by days overdue over the interval", () => {
    seed("three-days-on-sixty", 3, 60);
    seed("three-days-on-one", 3, 1);
    expect(dueQueue(NOW)).toEqual(["three-days-on-one", "three-days-on-sixty"]);
  });

  it("interleaves by the section the check map gives each card", () => {
    const [first, second] = getManifestSections().map((s) => sectionCheckIds(s.slug).slice(0, 2));
    // One section's two cards are the two most urgent.
    seed(first[0], 9, 1);
    seed(first[1], 8, 1);
    seed(second[0], 2, 1);
    seed(second[1], 1, 1);
    expect(dueQueue(NOW)).toEqual([first[0], second[0], first[1], second[1]]);
  });
});
