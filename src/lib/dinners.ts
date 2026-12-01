import { randomBytes } from "node:crypto";
import { db, isUniqueViolation } from "./supabase";
import { siteUrl } from "./env";
import { localDate } from "./time";
import type { Dish, Reader, ReaderDinner } from "./types";

export const DISH_FIELDS = "id, title, dek, hero_media_url, publish_date, total_minutes";

/** 12 random URL-safe characters. Hard to guess; it's the key to a cook page. */
export function newToken(): string {
  return randomBytes(9).toString("base64url");
}

export function cookLink(token: string, step?: number): string {
  return `${siteUrl()}/cook/${token}${step ? `?step=${step}` : ""}`;
}

export async function findReaderByPhone(phone: string): Promise<Reader | null> {
  const { data, error } = await db().from("readers").select("*").eq("phone", phone).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Reader | null;
}

export async function dishForDate(date: string): Promise<Dish | null> {
  const { data, error } = await db().from("dishes").select(DISH_FIELDS).eq("publish_date", date).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Dish | null;
}

export async function nextDishAfter(date: string): Promise<Dish | null> {
  const { data, error } = await db()
    .from("dishes")
    .select(DISH_FIELDS)
    .gt("publish_date", date)
    .order("publish_date", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Dish | null;
}

/**
 * Which dish is the reader talking about? The issue we most recently sent them
 * (in the last 18 hours), otherwise the dish published for their today.
 */
export async function currentDishFor(reader: Reader): Promise<Dish | null> {
  const since = new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString();
  const { data: lastIssue } = await db()
    .from("messages")
    .select("dish_id")
    .eq("reader_id", reader.id)
    .eq("kind", "issue")
    .in("status", ["queued", "accepted", "sending", "sent", "delivered", "simulated"])
    .gte("created_at", since)
    .not("dish_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lastIssue?.dish_id) {
    const { data } = await db().from("dishes").select(DISH_FIELDS).eq("id", lastIssue.dish_id).maybeSingle();
    if (data) return data as Dish;
  }
  return dishForDate(localDate(reader.timezone));
}

/** Get this reader's dinner for this dish, creating it if needed. */
export async function getOrCreateDinner(reader: Reader, dish: Dish): Promise<ReaderDinner> {
  const find = () =>
    db().from("reader_dinners").select("*").eq("reader_id", reader.id).eq("dish_id", dish.id).maybeSingle();

  const existing = await find();
  if (existing.data) return existing.data as ReaderDinner;

  const { data, error } = await db()
    .from("reader_dinners")
    .insert({ reader_id: reader.id, dish_id: dish.id, token: newToken(), status: "awaiting_time" })
    .select("*")
    .single();
  if (error) {
    // Two texts at once: the other one created it.
    if (isUniqueViolation(error)) {
      const again = await find();
      if (again.data) return again.data as ReaderDinner;
    }
    throw new Error(error.message);
  }
  return data as ReaderDinner;
}
