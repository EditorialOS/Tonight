// The ONLY place that sends texts.
//
// 1. Checks opt-in. No recorded opt-in → not sent (logged as "blocked").
// 2. Writes the message to the messages table before sending.
//    A dedupe_key makes scheduled sends safe to retry: the second insert fails.
// 3. Sends through Twilio, or logs it as "simulated" in dry-run mode.

import twilio from "twilio";
import { db, isUniqueViolation } from "./supabase";
import { isDryRun, siteUrl, twilioConfig } from "./env";

export type MessageKind = "issue" | "welcome" | "reply" | "test" | "twilio_auto";

export interface SendInput {
  to: string;
  body: string;
  kind: MessageKind;
  mediaUrl?: string | null;
  dishId?: string | null;
  /** Set for scheduled sends. A key can only ever be sent once. */
  dedupeKey?: string | null;
  /** Answering someone who just texted us. Allowed even if they never signed up. */
  isReplyToInbound?: boolean;
  /** Log only; don't hand to Twilio. Used by the admin simulator. */
  simulate?: boolean;
}

export type SendStatus = "sent" | "simulated" | "duplicate" | "blocked" | "failed";

export interface SendResult {
  status: SendStatus;
  messageId?: string;
  error?: string;
  errorCode?: number;
}

let client: ReturnType<typeof twilio> | null = null;
function twilioClient() {
  if (!client) {
    const { accountSid, authToken } = twilioConfig();
    client = twilio(accountSid, authToken);
  }
  return client;
}

export async function sendMessage(input: SendInput): Promise<SendResult> {
  const supabase = db();

  const { data: reader } = await supabase
    .from("readers")
    .select("id, opt_in_at, opted_out_at, opt_in_source")
    .eq("phone", input.to)
    .maybeSingle();

  const optedIn = Boolean(reader?.opt_in_at) && !reader?.opted_out_at;
  const optedOut = Boolean(reader?.opted_out_at);
  // Simulator readers have made-up numbers; never hand them to Twilio.
  const simulate = input.simulate || isDryRun() || reader?.opt_in_source === "simulator";

  const row = {
    direction: "outbound" as const,
    reader_id: reader?.id ?? null,
    phone: input.to,
    body: input.body,
    media_url: input.mediaUrl ?? null,
    kind: input.kind,
    dish_id: input.dishId ?? null,
    dedupe_key: input.dedupeKey ?? null,
  };

  // Opt-in guard. Replies to someone who texted us first are allowed, unless they opted out.
  if (optedOut || (!optedIn && !input.isReplyToInbound)) {
    const reason = optedOut ? "Reader opted out (STOP)" : "No recorded opt-in";
    await supabase.from("messages").insert({ ...row, dedupe_key: null, status: "blocked", error: reason });
    return { status: "blocked", error: reason };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("messages")
    .insert({
      ...row,
      status: simulate ? "simulated" : "queued",
      sent_at: simulate ? new Date().toISOString() : null,
    })
    .select("id")
    .single();

  if (insertError) {
    if (input.dedupeKey && isUniqueViolation(insertError)) return { status: "duplicate" };
    throw new Error(`Couldn't log outgoing message: ${insertError.message}`);
  }

  if (simulate) return { status: "simulated", messageId: inserted.id };

  const { messagingServiceSid, phoneNumber } = twilioConfig();
  const site = siteUrl();
  try {
    const msg = await twilioClient().messages.create({
      to: input.to,
      body: input.body,
      ...(messagingServiceSid ? { messagingServiceSid } : { from: phoneNumber }),
      ...(input.mediaUrl ? { mediaUrl: [input.mediaUrl] } : {}),
      // Twilio reports delivery back here. It needs a public https address.
      ...(site.startsWith("https://") ? { statusCallback: `${site}/api/twilio/status` } : {}),
    });
    await supabase
      .from("messages")
      .update({ twilio_sid: msg.sid, status: msg.status ?? "sent", sent_at: new Date().toISOString() })
      .eq("id", inserted.id);
    return { status: "sent", messageId: inserted.id };
  } catch (err) {
    const e = err as { code?: number; message?: string };
    const error = `${e.code ?? "error"}: ${e.message ?? String(err)}`;
    await supabase.from("messages").update({ status: "failed", error }).eq("id", inserted.id);
    return { status: "failed", messageId: inserted.id, error, errorCode: e.code };
  }
}

/** Record a text a reader sent us. */
export async function logInbound(opts: {
  from: string;
  body: string;
  kind: string;
  readerId: string | null;
  twilioSid?: string | null;
  mediaUrl?: string | null;
}) {
  const { error } = await db().from("messages").insert({
    direction: "inbound",
    phone: opts.from,
    body: opts.body,
    kind: opts.kind,
    reader_id: opts.readerId,
    twilio_sid: opts.twilioSid ?? null,
    media_url: opts.mediaUrl ?? null,
    status: "received",
    sent_at: new Date().toISOString(),
  });
  // A repeated webhook for the same MessageSid is fine to ignore.
  if (error && !isUniqueViolation(error)) throw new Error(`Couldn't log inbound text: ${error.message}`);
  return { duplicate: isUniqueViolation(error) };
}

/** Record a reply Twilio sends on our behalf (STOP/START/HELP), so the log is complete. */
export async function logTwilioAutoReply(opts: {
  to: string;
  body: string;
  readerId: string | null;
  simulate: boolean;
}) {
  await db().from("messages").insert({
    direction: "outbound",
    phone: opts.to,
    body: opts.body,
    kind: "twilio_auto",
    reader_id: opts.readerId,
    status: opts.simulate ? "simulated" : "by_twilio",
    sent_at: new Date().toISOString(),
  });
}
