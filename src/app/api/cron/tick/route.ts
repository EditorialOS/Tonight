// The scheduler. Call it as often as you like (every minute is ideal); it
// only sends what is due and never sends the same thing twice.
//
// Who calls it:
//   • Vercel Cron (vercel.json). Vercel adds the CRON_SECRET header itself.
//   • Supabase Cron, every minute, for free (see supabase/schedule.sql).
// Both can run at once safely.

import { sendDueIssues } from "@/lib/issue";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && req.headers.get("authorization") === `Bearer ${secret}`;
}

async function tick(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const issue = await sendDueIssues();
    return Response.json({ ok: true, at: new Date().toISOString(), issue });
  } catch (err) {
    console.error("cron tick failed", err);
    return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

export const GET = tick;
export const POST = tick;
