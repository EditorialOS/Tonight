import twilio from "twilio";
import { siteUrl, twilioConfig } from "./env";

/**
 * Read a Twilio webhook and check it really came from Twilio.
 *
 * Twilio signs the exact URL it called. That might be your custom domain or
 * the *.vercel.app address, so we accept either.
 */
export async function readTwilioWebhook(req: Request): Promise<{ ok: boolean; params: Record<string, string> }> {
  const raw = await req.text();
  const params = Object.fromEntries(new URLSearchParams(raw));
  const { authToken } = twilioConfig();
  const signature = req.headers.get("x-twilio-signature");
  if (!authToken || !signature) return { ok: false, params };

  const url = new URL(req.url);
  const pathAndQuery = `${url.pathname}${url.search}`;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || "https";

  const candidates = new Set([`${siteUrl()}${pathAndQuery}`, url.toString()]);
  if (host) candidates.add(`${proto}://${host}${pathAndQuery}`);

  for (const candidate of candidates) {
    if (twilio.validateRequest(authToken, signature, candidate, params)) return { ok: true, params };
  }
  return { ok: false, params };
}

export function emptyTwiml(): Response {
  return new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
    headers: { "Content-Type": "text/xml" },
  });
}
