// Turns an incoming text into one clear intent.

import { parseClock, type Clock } from "./time";
import type { Rating } from "./types";

export type Intent =
  | { type: "stop" }
  | { type: "start" }
  | { type: "help" }
  | { type: "cook"; time: Clock | null }
  | { type: "time"; time: Clock }
  | { type: "rate"; rating: Rating }
  | { type: "unknown" };

// Carrier/Twilio keywords. Matched against the whole message, like Twilio does.
const STOP = new Set([
  "STOP", "STOPALL", "STOP ALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT",
  "REVOKE", "OPTOUT", "OPT OUT",
]);
const START = new Set(["START", "UNSTOP", "YES"]);
const HELP = new Set(["HELP", "INFO"]);

const RATINGS: Array<[RegExp, Rating]> = [
  [/^(LOVED|LOVE|LOVED IT|LOVE IT|LOVED THIS|LOVE THIS)$/, "loved"],
  [/^(FINE|OK|OKAY|IT WAS FINE|ITS FINE|IT'S FINE)$/, "fine"],
  [/^(NOT AGAIN|NOTAGAIN|NEVER AGAIN|NOT FOR US)$/, "not_again"],
];

/** Uppercase, trim, squash spaces, and drop emoji/punctuation at the edges. */
export function normalize(body: string): string {
  return body
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}:.' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.']+|[.']+$/g, "")
    .trim();
}

export function parseInbound(body: string): Intent {
  const text = normalize(body);

  if (STOP.has(text)) return { type: "stop" };
  if (START.has(text)) return { type: "start" };
  if (HELP.has(text)) return { type: "help" };

  for (const [pattern, rating] of RATINGS) {
    if (pattern.test(text)) return { type: "rate", rating };
  }

  const cook = text.match(/^(?:COOK|COOKING|I'M IN|IM IN)\b(.*)$/);
  if (cook) {
    const rest = cook[1].replace(/\b(TONIGHT|IT|THIS)\b/g, " ").trim();
    return { type: "cook", time: rest ? parseClock(rest) : null };
  }

  const time = parseClock(text);
  if (time) return { type: "time", time };

  return { type: "unknown" };
}
