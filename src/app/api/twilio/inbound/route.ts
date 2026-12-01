// Twilio calls this when someone texts our number.
// Set it in Twilio: Messaging Service → Integration → "Send a webhook",
// Request URL = https://YOUR-SITE/api/twilio/inbound (HTTP POST).

import { handleInbound } from "@/lib/inbound";
import { emptyTwiml, readTwilioWebhook } from "@/lib/twilio-webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  const { ok, params } = await readTwilioWebhook(req);
  if (!ok) return new Response("Invalid Twilio signature", { status: 403 });

  try {
    await handleInbound({
      from: params.From,
      body: params.Body ?? "",
      twilioSid: params.MessageSid ?? null,
      mediaUrl: Number(params.NumMedia) > 0 ? params.MediaUrl0 : null,
    });
  } catch (err) {
    // Log it (visible in Vercel → Logs) but still answer Twilio, so it doesn't retry or alert.
    console.error("inbound text failed", err);
  }
  // We reply with separate API calls (so every reply is logged), not with TwiML.
  return emptyTwiml();
}
