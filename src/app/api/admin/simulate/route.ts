// The text simulator. Runs the real inbound logic and the real issue, but
// every outgoing text is logged as "simulated" instead of sent. Works before
// Twilio is approved, so you can demo the whole flow.

import { randomInt } from "node:crypto";
import { adminGuard } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";
import { handleInbound } from "@/lib/inbound";
import { sendIssueNow } from "@/lib/issue";
import { currentDishFor, findReaderByPhone, DISH_FIELDS } from "@/lib/dinners";
import { isValidTimeZone } from "@/lib/time";
import { isDryRun } from "@/lib/env";

export const dynamic = "force-dynamic";

async function thread(phone: string) {
  const { data } = await db()
    .from("messages")
    .select("id, direction, body, media_url, kind, status, created_at")
    .eq("phone", phone)
    .order("created_at", { ascending: false })
    .limit(80);
  return (data ?? []).reverse();
}

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;

  const [readers, dishes] = await Promise.all([
    db()
      .from("readers")
      .select("id, phone, timezone, has_kids, opt_in_source, opted_out_at")
      .not("opt_in_at", "is", null)
      .order("created_at", { ascending: false })
      .limit(50),
    db().from("dishes").select(DISH_FIELDS).order("publish_date", { ascending: false }).limit(30),
  ]);
  return Response.json({ readers: readers.data ?? [], dishes: dishes.data ?? [], dryRun: isDryRun() });
}

export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  const input = await req.json();
  const action = String(input.action ?? "");

  if (action === "create_reader") {
    const timezone = isValidTimeZone(input.timezone) ? input.timezone : "America/Los_Angeles";
    // 555 numbers are fictional. Simulator readers are never handed to Twilio.
    const phone = `+1555${String(randomInt(0, 10_000_000)).padStart(7, "0")}`;
    const { data, error } = await db()
      .from("readers")
      .insert({
        phone,
        timezone,
        has_kids: Boolean(input.has_kids),
        household: 2,
        opt_in_at: new Date().toISOString(),
        opt_in_source: "simulator",
        opt_in_text: "Simulator reader — not a real phone. Never texted.",
      })
      .select("id, phone, timezone, has_kids, opt_in_source, opted_out_at")
      .single();
    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ reader: data, thread: [] });
  }

  const phone = String(input.phone ?? "");
  if (!phone) return Response.json({ error: "Pick a reader" }, { status: 400 });

  if (action === "text") {
    const body = String(input.body ?? "").slice(0, 1600);
    if (!body.trim()) return Response.json({ error: "Type a message" }, { status: 400 });
    await handleInbound({ from: phone, body, simulate: true });
    return Response.json({ thread: await thread(phone) });
  }

  if (action === "issue") {
    let dishId = input.dishId ? String(input.dishId) : null;
    if (!dishId) {
      const reader = await findReaderByPhone(phone);
      const dish = reader ? await currentDishFor(reader) : null;
      dishId = dish?.id ?? null;
    }
    if (!dishId) return Response.json({ error: "No dish for this reader's today. Pick one." }, { status: 400 });
    const result = await sendIssueNow(dishId, { phone }, true);
    return Response.json({ result, thread: await thread(phone) });
  }

  if (action === "reset") {
    const reader = await findReaderByPhone(phone);
    if (!reader || reader.opt_in_source !== "simulator") {
      return Response.json({ error: "Only simulator readers can be reset." }, { status: 400 });
    }
    await db().from("messages").delete().eq("phone", phone);
    await db().from("reader_dinners").delete().eq("reader_id", reader.id);
    await db().from("readers").update({ opted_out_at: null }).eq("id", reader.id);
    return Response.json({ thread: [] });
  }

  if (action === "thread") return Response.json({ thread: await thread(phone) });

  return Response.json({ error: "Unknown action" }, { status: 400 });
}
