// Time helpers. Everything is stored in UTC; these convert to and from a
// reader's local wall clock using their IANA timezone.

import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export interface Clock {
  hour: number; // 0–23
  minute: number; // 0–59
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The reader's calendar date right now, as YYYY-MM-DD. */
export function localDate(tz: string, at: Date = new Date()): string {
  return formatInTimeZone(at, tz, "yyyy-MM-dd");
}

/** Minutes since local midnight (e.g. 8:30am → 510). */
export function localMinutes(tz: string, at: Date = new Date()): number {
  const [h, m] = formatInTimeZone(at, tz, "H:m").split(":").map(Number);
  return h * 60 + m;
}

/** A local wall-clock time on a local date → the real moment in UTC. */
export function zonedToUtc(date: string, clock: Clock, tz: string): Date {
  const hh = String(clock.hour).padStart(2, "0");
  const mm = String(clock.minute).padStart(2, "0");
  return fromZonedTime(`${date}T${hh}:${mm}:00`, tz);
}

/** "6:30pm", "7pm" — how a time reads in a text. */
export function formatClock(at: Date, tz: string): string {
  const s = formatInTimeZone(at, tz, "h:mmaaa"); // 6:30pm
  return s.replace(":00", "");
}

/** "Monday" for a YYYY-MM-DD date. */
export function weekdayName(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

/** "Monday, Dec 1" for a YYYY-MM-DD date. */
export function shortDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

const FILLER = /\b(dinner|eat|eating|at|around|about|tonight|today|please|pls|ish|by|maybe|lets|let's|say|o'?clock)\b/g;

/**
 * Read a dinner time out of a text. Accepts "6:30", "630", "6.30", "7",
 * "7pm", "6:30 PM", "18:30", "at 6:30 tonight". A bare 1–11 means evening
 * (it's dinner), so "6" is 6pm. Returns null if it isn't a time.
 */
export function parseClock(input: string): Clock | null {
  const text = input
    .toLowerCase()
    .replace(/(\d)\s*-?ish\b/g, "$1") // "7ish" → "7"
    .replace(FILLER, " ")
    .replace(/[~!?,]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.$/, "");

  const m = text.match(/^(\d{1,2})(?:\s*[:.]?\s*(\d{2}))?\s*(a|am|a\.m\.?|p|pm|p\.m\.?)?$/);
  if (!m) return null;

  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  const meridiem = m[3]?.startsWith("a") ? "am" : m[3]?.startsWith("p") ? "pm" : null;

  if (minute > 59) return null;

  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === "am") hour = hour === 12 ? 0 : hour;
    else hour = hour === 12 ? 12 : hour + 12;
  } else {
    if (hour > 23) return null;
    if (hour >= 1 && hour <= 11) hour += 12; // "6:30" means 6:30pm
  }
  return { hour, minute };
}
