// Password protection for /admin. One shared password (ADMIN_PASSWORD).
// The cookie holds a signature derived from the password, so changing the
// password logs everyone out.

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const ADMIN_COOKIE = "tonight_admin";

function sessionValue(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return null;
  return createHmac("sha256", password).update("tonight-admin-session-v1").digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHmac("sha256", "compare").update(a).digest();
  const hb = createHmac("sha256", "compare").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkPassword(attempt: string): boolean {
  const password = process.env.ADMIN_PASSWORD;
  return Boolean(password) && safeEqual(attempt, password!);
}

export function newSessionValue(): string {
  const value = sessionValue();
  if (!value) throw new Error("ADMIN_PASSWORD is not set");
  return value;
}

export async function isAdmin(): Promise<boolean> {
  const expected = sessionValue();
  if (!expected) return false;
  const actual = (await cookies()).get(ADMIN_COOKIE)?.value;
  return Boolean(actual) && safeEqual(actual!, expected);
}

/** Use at the top of admin pages. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** Use at the top of admin API routes. Returns a 401 response, or null if OK. */
export async function adminGuard(): Promise<Response | null> {
  return (await isAdmin()) ? null : Response.json({ error: "Not signed in" }, { status: 401 });
}
