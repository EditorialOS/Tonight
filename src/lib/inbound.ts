// What happens when someone texts us.

import { db } from "./supabase";
import { siteUrl, supportEmail } from "./env";
import { copy, twilioKeywordReplies } from "./copy";
import { parseInbound, type Intent } from "./keywords";
import { logInbound, logTwilioAutoReply, sendMessage } from "./send";
import { formatClock, localDate, shortDate, zonedToUtc, type Clock } from "./time";
import {
  cookLink,
  currentDishFor,
  findReaderByPhone,
  getOrCreateDinner,
  nextDishAfter,
} from "./dinners";
import type { Dish, Rating, Reader } from "./types";

export interface InboundInput {
  from: string; // E.164
  body: string;
  twilioSid?: string | null;
  mediaUrl?: string | null;
  /** Admin simulator: run the real logic, but don't send real texts. */
  simulate?: boolean;
}

export async function handleInbound(input: InboundInput): Promise<{ intent: Intent["type"] }> {
  const intent = parseInbound(input.body);
  const reader = await findReaderByPhone(input.from);

  const { duplicate } = await logInbound({
    from: input.from,
    body: input.body,
    kind: intent.type,
    readerId: reader?.id ?? null,
    twilioSid: input.twilioSid,
    mediaUrl: input.mediaUrl,
  });
  if (duplicate) return { intent: intent.type }; // Twilio retried; we already handled it.

  const simulate = Boolean(input.simulate);
  const reply = (body: string, dishId?: string) =>
    sendMessage({
      to: input.from,
      body,
      kind: "reply",
      dishId: dishId ?? null,
      isReplyToInbound: true,
      simulate,
    });

  // STOP / START / HELP: Twilio replies to these itself. We record and stay quiet.
  const keywordReplies = twilioKeywordReplies(supportEmail());
  if (intent.type === "stop" || intent.type === "start" || intent.type === "help") {
    if (intent.type === "stop" && reader) {
      await db().from("readers").update({ opted_out_at: new Date().toISOString() }).eq("id", reader.id);
    }
    if (intent.type === "start" && reader?.opt_in_at) {
      await db().from("readers").update({ opted_out_at: null }).eq("id", reader.id);
    }
    await logTwilioAutoReply({
      to: input.from,
      body: keywordReplies[intent.type],
      readerId: reader?.id ?? null,
      simulate,
    });
    return { intent: intent.type };
  }

  if (!reader || !reader.opt_in_at) {
    await reply(copy.notSignedUp(siteUrl()));
    return { intent: intent.type };
  }
  if (reader.opted_out_at) {
    // They texted STOP earlier. Twilio blocks anything we'd send, so say nothing.
    return { intent: intent.type };
  }

  switch (intent.type) {
    case "cook":
      await startCooking(reader, intent.time, reply);
      break;
    case "time":
      await startCooking(reader, intent.time, reply);
      break;
    case "rate":
      await rate(reader, intent.rating, reply);
      break;
    default:
      await reply(copy.fallback);
  }
  return { intent: intent.type };
}

type Reply = (body: string, dishId?: string) => Promise<unknown>;

async function replyNoDish(reader: Reader, reply: Reply) {
  const next = await nextDishAfter(localDate(reader.timezone));
  await reply(copy.noDish(next ? shortDate(next.publish_date) : null));
}

/** COOK, COOK 6:30, or just "6:30". */
async function startCooking(reader: Reader, time: Clock | null, reply: Reply) {
  const dish = await currentDishFor(reader);
  if (!dish) return replyNoDish(reader, reply);

  const dinner = await getOrCreateDinner(reader, dish);

  if (time) return setDinnerTime(reader, dish, dinner.id, dinner.token, time, reply);

  if (dinner.status === "scheduled" && dinner.dinner_time) {
    return reply(
      copy.alreadyScheduled({
        dinner: formatClock(new Date(dinner.dinner_time), reader.timezone),
        link: cookLink(dinner.token),
      }),
      dish.id,
    );
  }
  return reply(copy.askTime, dish.id);
}

async function setDinnerTime(
  reader: Reader,
  dish: Dish,
  dinnerId: string,
  token: string,
  time: Clock,
  reply: Reply,
) {
  const now = new Date();
  const at = zonedToUtc(localDate(reader.timezone, now), time, reader.timezone);
  const tz = reader.timezone;

  if (at.getTime() <= now.getTime()) {
    return reply(copy.timePassed(formatClock(at, tz)), dish.id);
  }

  const { error } = await db()
    .from("reader_dinners")
    .update({ dinner_time: at.toISOString(), status: "scheduled" })
    .eq("id", dinnerId);
  if (error) throw new Error(error.message);

  const startBy = dish.total_minutes ? new Date(at.getTime() - dish.total_minutes * 60_000) : null;
  const tight = Boolean(startBy && startBy.getTime() < now.getTime());

  return reply(
    copy.scheduled({
      dinner: formatClock(at, tz),
      startBy: startBy && !tight ? formatClock(startBy, tz) : null,
      tight,
      link: cookLink(token),
    }),
    dish.id,
  );
}

/** LOVED / FINE / NOT AGAIN → the reader's most recent dinner. */
async function rate(reader: Reader, rating: Rating, reply: Reply) {
  const since = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const { data: dinner } = await db()
    .from("reader_dinners")
    .select("id, dish_id")
    .eq("reader_id", reader.id)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (dinner) {
    await db()
      .from("reader_dinners")
      .update({ rating, rated_at: new Date().toISOString(), status: "cooked" })
      .eq("id", dinner.id);
  }
  return reply(copy.rated[rating], dinner?.dish_id);
}
