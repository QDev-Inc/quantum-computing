/**
 * A calendar event for the day the next review cards come due, as an .ics file
 * the browser builds itself. No account, no email, no server: the reminder
 * lives in the learner's own calendar.
 *
 * The event starts at 18:00 with no time zone, so it is 18:00 wherever the
 * calendar is. Cards come due at midnight UTC, which every time zone has
 * passed by 18:00 on that date (the latest, UTC+14, passes it at 14:00), so
 * the cards are always waiting when the reminder appears.
 */

import { utf8Encode } from "./utf8";

const DAY_MS = 86_400_000;

/** "20261230" for an epoch-day. */
function icsDate(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10).replace(/-/g, "");
}

/** RFC 5545 text: backslash, comma, semicolon and newline are escaped. */
function escapeText(text: string): string {
  return text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
}

/** RFC 5545 folding: no line over 75 octets; a continuation starts with a space. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = utf8Encode(char).length;
    if (size + bytes > 75) {
      out.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join("\r\n");
}

export interface ReviewReminder {
  /** The epoch-day the cards come due. */
  day: number;
  title: string;
  description: string;
  /** The page to open: the site's /review, as an absolute URL. */
  url: string;
}

export function reviewReminderIcs({ day, title, description, url }: ReviewReminder, nowMs: number): string {
  const date = icsDate(day);
  const stamp = new Date(nowMs).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//QDEV//Quantum Learner//EN",
      "BEGIN:VEVENT",
      // One reminder per date: adding it twice updates the event.
      `UID:review-${date}@${new URL(url).host}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${date}T180000`,
      `DTEND:${date}T181500`,
      `SUMMARY:${escapeText(title)}`,
      `DESCRIPTION:${escapeText(`${description}\n${url}`)}`,
      `URL:${url}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(title)}`,
      "TRIGGER:PT0M",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}

/** The same file as a link address, so the reminder is an ordinary download link. */
export function reviewReminderHref(reminder: ReviewReminder, nowMs: number): string {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(reviewReminderIcs(reminder, nowMs))}`;
}

/** "review-2026-12-30.ics" */
export function reviewReminderFilename(day: number): string {
  return `review-${new Date(day * DAY_MS).toISOString().slice(0, 10)}.ics`;
}
