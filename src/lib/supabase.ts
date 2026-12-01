import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./env";

let client: SupabaseClient | null = null;

/** Server-side database client. Uses the secret key, so never import this into a client component. */
export function db(): SupabaseClient {
  if (!client) {
    const { url, secretKey } = supabaseConfig();
    client = createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export const MEDIA_BUCKET = "media";

/** Postgres "unique violation" — used to detect duplicates and races. */
export function isUniqueViolation(error: { code?: string } | null | undefined): boolean {
  return error?.code === "23505";
}
