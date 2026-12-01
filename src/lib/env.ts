// One place to read configuration. Server-only.

export class ConfigError extends Error {}

function trimSlash(url: string) {
  return url.replace(/\/+$/, "");
}

/** The public address of the site, used in links inside texts. */
export function siteUrl(): string {
  const explicit = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return trimSlash(explicit);
  // Vercel sets this automatically to your production domain.
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "http://localhost:3000";
}

export function supabaseConfig() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !secretKey) {
    throw new ConfigError(
      "Supabase isn't connected yet. Set SUPABASE_URL and SUPABASE_SECRET_KEY (see SETUP.md).",
    );
  }
  return { url: trimSlash(url), secretKey, publishableKey: publishableKey ?? null };
}

export function twilioConfig() {
  return {
    accountSid: process.env.TWILIO_ACCOUNT_SID || "",
    authToken: process.env.TWILIO_AUTH_TOKEN || "",
    messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID || "",
    phoneNumber: process.env.TWILIO_PHONE_NUMBER || "",
  };
}

/**
 * Dry run: log messages as "simulated" instead of sending them.
 * On when TWILIO_DRY_RUN=true, or when Twilio isn't configured yet.
 */
export function isDryRun(): boolean {
  if (process.env.TWILIO_DRY_RUN === "true") return true;
  const t = twilioConfig();
  return !t.accountSid || !t.authToken || (!t.messagingServiceSid && !t.phoneNumber);
}

export function supportEmail(): string {
  return process.env.SUPPORT_EMAIL || "";
}

/** The number readers text, shown on the site (e.g. +14155550123). Optional. */
export function publicPhoneNumber(): string {
  return process.env.TWILIO_PHONE_NUMBER || "";
}
