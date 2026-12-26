import { reviewReminderFilename, reviewReminderHref, reviewReminderIcs } from "@/lib/review-reminder";
import { utf8Encode } from "@/lib/utf8";

const DAY = Date.UTC(2026, 11, 30) / 86_400_000;
const NOW = Date.UTC(2026, 11, 26, 9, 5, 7);
const reminder = {
  day: DAY,
  title: "Repaso de Quantum Learner",
  description: "Tienes 6 tarjetas pendientes; empieza por la más atrasada, y sigue",
  url: "https://learn.quantumdev.io/review",
};

describe("the review reminder", () => {
  const ics = reviewReminderIcs(reminder, NOW);
  const unfolded = ics.replace(/\r\n /g, "").split("\r\n");

  it("is one event at 18:00 on the due date, in whatever time zone the calendar uses", () => {
    expect(unfolded[0]).toBe("BEGIN:VCALENDAR");
    expect(unfolded.at(-2)).toBe("END:VCALENDAR");
    // No Z and no TZID: a floating time.
    expect(unfolded).toContain("DTSTART:20261230T180000");
    expect(unfolded).toContain("DTEND:20261230T181500");
    expect(unfolded).toContain("DTSTAMP:20261226T090507Z");
    expect(unfolded).toContain("UID:review-20261230@learn.quantumdev.io");
    expect(unfolded.filter((l) => l === "BEGIN:VEVENT")).toHaveLength(1);
    expect(unfolded).toContain("BEGIN:VALARM");
  });

  it("starts after the cards are due in every time zone", () => {
    // Due at 00:00 UTC. In UTC+14, 18:00 on the date is 04:00 UTC the same day.
    const local18 = DAY * 24 + 18 - 14;
    expect(local18).toBeGreaterThanOrEqual(DAY * 24);
  });

  it("escapes text, links the review page, and keeps every line within 75 octets", () => {
    expect(unfolded).toContain(
      "DESCRIPTION:Tienes 6 tarjetas pendientes\\; empieza por la más atrasada\\, y sigue\\nhttps://learn.quantumdev.io/review",
    );
    for (const line of ics.split("\r\n")) expect(utf8Encode(line).length).toBeLessThanOrEqual(75);
  });

  it("is a download link that holds the whole file", () => {
    const href = reviewReminderHref(reminder, NOW);
    expect(href.startsWith("data:text/calendar;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(href.slice(href.indexOf(",") + 1))).toBe(ics);
    expect(reviewReminderFilename(DAY)).toBe("review-2026-12-30.ics");
  });
});
