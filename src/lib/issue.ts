// The 8am issue.

import { db } from "./supabase";
import { copy } from "./copy";
import { sendMessage, type SendResult, type SendStatus } from "./send";
import { localDate, localMinutes, weekdayName } from "./time";
import { DISH_FIELDS } from "./dinners";
import type { Dish, Reader } from "./types";

/**
 * Issues go out once local time reaches 8:00. With an every-minute scheduler
 * that's 8:00 on the dot. If runs are missed (or you're on Vercel's free
 * once-a-day cron), it catches up until noon, then skips the day rather than
 * sending a morning text in the afternoon.
 */
export const ISSUE_WINDOW = { startMinutes: 8 * 60, endMinutes: 12 * 60 };

export function composeIssue(dish: Pick<Dish, "title" | "dek" | "publish_date" | "total_minutes">): string {
  return copy.issue({
    weekday: weekdayName(dish.publish_date),
    title: dish.title,
    dek: dish.dek,
    totalMinutes: dish.total_minutes,
  });
}

type Counts = Record<SendStatus, number>;
const emptyCounts = (): Counts => ({ sent: 0, simulated: 0, duplicate: 0, blocked: 0, failed: 0 });

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<SendResult>, counts: Counts) {
  for (let i = 0; i < items.length; i += size) {
    const results = await Promise.all(items.slice(i, i + size).map(fn));
    for (const r of results) counts[r.status]++;
  }
}

/** Every reader who has opted in and not opted out (simulator readers excluded). */
async function activeReaders(): Promise<Reader[]> {
  const all: Reader[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await db()
      .from("readers")
      .select("*")
      .not("opt_in_at", "is", null)
      .is("opted_out_at", null)
      .or("opt_in_source.is.null,opt_in_source.neq.simulator")
      .order("created_at")
      .range(from, from + page - 1);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as Reader[]));
    if (!data || data.length < page) break;
  }
  return all;
}

/** Called by the scheduler. Sends today's issue to every reader whose local time is in the window. */
export async function sendDueIssues(now: Date = new Date()) {
  const readers = await activeReaders();

  const due: Array<{ reader: Reader; date: string }> = [];
  for (const reader of readers) {
    const minutes = localMinutes(reader.timezone, now);
    if (minutes >= ISSUE_WINDOW.startMinutes && minutes < ISSUE_WINDOW.endMinutes) {
      due.push({ reader, date: localDate(reader.timezone, now) });
    }
  }

  const counts = emptyCounts();
  if (due.length === 0) return { readersChecked: readers.length, due: 0, ...counts };

  const dates = [...new Set(due.map((d) => d.date))];
  const { data: dishes, error } = await db().from("dishes").select(DISH_FIELDS).in("publish_date", dates);
  if (error) throw new Error(error.message);
  const byDate = new Map((dishes as Dish[]).map((d) => [d.publish_date, d]));

  const sends = due.flatMap(({ reader, date }) => {
    const dish = byDate.get(date);
    return dish ? [{ reader, dish }] : [];
  });

  await inBatches(
    sends,
    5,
    ({ reader, dish }) =>
      sendMessage({
        to: reader.phone,
        body: composeIssue(dish),
        mediaUrl: dish.hero_media_url,
        kind: "issue",
        dishId: dish.id,
        dedupeKey: `issue:${dish.id}:${reader.id}`,
      }),
    counts,
  );

  return { readersChecked: readers.length, due: sends.length, ...counts };
}

/**
 * Admin "send now". To one phone: always sends (for testing; it must be an
 * opted-in reader). To everyone: each reader still gets each dish only once.
 */
export async function sendIssueNow(dishId: string, target: { phone: string } | "all", simulate = false) {
  const { data: dish, error } = await db().from("dishes").select(DISH_FIELDS).eq("id", dishId).single();
  if (error || !dish) throw new Error("Dish not found");

  const counts = emptyCounts();
  const base = {
    body: composeIssue(dish as Dish),
    mediaUrl: (dish as Dish).hero_media_url,
    kind: "issue" as const,
    dishId,
    simulate,
  };

  if (target === "all") {
    const readers = await activeReaders();
    await inBatches(
      readers,
      5,
      (reader) => sendMessage({ ...base, to: reader.phone, dedupeKey: `issue:${dishId}:${reader.id}` }),
      counts,
    );
    return { readers: readers.length, ...counts };
  }

  const result = await sendMessage({ ...base, to: target.phone });
  counts[result.status]++;
  return { readers: 1, ...counts, error: result.error };
}
