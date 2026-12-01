// Shapes a dish into what the cook page needs. Times are turned into labels
// on the server, in the reader's timezone, so the phone's clock settings
// never matter.

import { formatClock, weekdayName } from "./time";
import type { Branch, Dish, Ingredient, Step } from "./types";

export type CookMode = "reader" | "demo" | "preview";

export interface CookStep {
  id: string;
  title: string;
  body: string;
  mediaUrl: string | null;
  branch: Branch;
  timerMinutes: number | null;
  /** "5:45pm" when we know their dinner time. */
  atLabel: string | null;
  /** "45 min before dinner" otherwise. */
  beforeLabel: string | null;
}

export interface CookData {
  mode: CookMode;
  title: string;
  dek: string;
  heroUrl: string | null;
  weekday: string;
  totalMinutes: number | null;
  dinnerLabel: string | null;
  ingredients: Array<{ name: string; quantity: string; pantry: boolean }>;
  steps: CookStep[];
  /** The number to text ratings to, if configured. */
  ratePhone: string | null;
}

function beforeLabel(minutes: number | null): string | null {
  if (minutes === null || minutes === undefined) return null;
  if (minutes === 0) return "At dinner";
  if (minutes < 60) return `${minutes} min before dinner`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h} hr${m ? ` ${m} min` : ""} before dinner`;
}

export function buildCookData(opts: {
  mode: CookMode;
  dish: Dish;
  steps: Step[];
  ingredients: Ingredient[];
  dinnerTime: string | null;
  timezone: string | null;
  hasKids: boolean;
  ratePhone: string | null;
}): CookData {
  const dinner = opts.dinnerTime ? new Date(opts.dinnerTime) : null;
  const tz = opts.timezone ?? "UTC";

  // Readers without kids skip the kids ending. Demo and admin preview show everything.
  const steps = [...opts.steps]
    .sort((a, b) => a.position - b.position)
    .filter((s) => opts.mode !== "reader" || opts.hasKids || s.branch !== "kids");

  return {
    mode: opts.mode,
    title: opts.dish.title,
    dek: opts.dish.dek,
    heroUrl: opts.dish.hero_media_url,
    weekday: weekdayName(opts.dish.publish_date),
    totalMinutes: opts.dish.total_minutes,
    dinnerLabel: dinner ? formatClock(dinner, tz) : null,
    ingredients: [...opts.ingredients]
      .sort((a, b) => a.position - b.position)
      .map(({ name, quantity, pantry }) => ({ name, quantity, pantry })),
    steps: steps.map((s) => ({
      id: s.id,
      title: s.title,
      body: s.body,
      mediaUrl: s.media_url,
      branch: s.branch,
      timerMinutes: s.timer_minutes,
      atLabel:
        dinner && s.minutes_before_dinner !== null
          ? formatClock(new Date(dinner.getTime() - s.minutes_before_dinner * 60_000), tz)
          : null,
      beforeLabel: beforeLabel(s.minutes_before_dinner),
    })),
    ratePhone: opts.ratePhone,
  };
}

/** Is this URL a video (as opposed to a photo)? */
export function isVideoUrl(url: string | null | undefined): boolean {
  return Boolean(url && /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(url));
}
