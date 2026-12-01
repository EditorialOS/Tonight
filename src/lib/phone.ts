import { parsePhoneNumberFromString } from "libphonenumber-js/min";

/**
 * Turn "(415) 555-0123" into "+14155550123". US numbers only for now:
 * the A2P 10DLC registration covers US carriers.
 */
export function normalizeUsPhone(input: string): string | null {
  const parsed = parsePhoneNumberFromString(input.trim(), "US");
  if (!parsed || !parsed.isValid() || parsed.country !== "US") return null;
  return parsed.number; // E.164
}

/** "+14155550123" → "(415) 555-0123" for display. */
export function prettyPhone(e164: string): string {
  const m = e164.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}
