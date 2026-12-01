// Twilio calls this as each outgoing text moves along: sent → delivered (or failed).

import { db } from "@/lib/supabase";
import { readTwilioWebhook } from "@/lib/twilio-webhook";

export const dynamic = "force-dynamic";

const FINAL = ["delivered", "undelivered", "failed", "read"];

export async function POST(req: Request) {
  const { ok, params } = await readTwilioWebhook(req);
  if (!ok) return new Response("Invalid Twilio signature", { status: 403 });

  const sid = params.MessageSid;
  const status = params.MessageStatus;
  if (!sid || !status) return new Response("ok");

  let query = db()
    .from("messages")
    .update({
      status,
      error: params.ErrorCode ? `${params.ErrorCode}${params.ErrorMessage ? `: ${params.ErrorMessage}` : ""}` : null,
    })
    .eq("twilio_sid", sid);

  // Updates can arrive out of order. Never let "sent" overwrite "delivered".
  if (!FINAL.includes(status)) query = query.not("status", "in", `(${FINAL.join(",")})`);

  const { error } = await query;
  if (error) console.error("status update failed", error);
  return new Response("ok");
}
