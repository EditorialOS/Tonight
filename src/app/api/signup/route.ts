import { db } from "@/lib/supabase";
import { CONSENT_TEXT, copy } from "@/lib/copy";
import { normalizeUsPhone } from "@/lib/phone";
import { isValidTimeZone } from "@/lib/time";
import { sendMessage } from "@/lib/send";
import { ConfigError } from "@/lib/env";

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad("Couldn't read that form.");
  }

  // Bots fill in the hidden "company" field. Pretend it worked; send nothing.
  if (body.company) return Response.json({ ok: true });

  const phone = normalizeUsPhone(String(body.phone ?? ""));
  if (!phone) return bad("That doesn't look like a US mobile number.");

  const timezone = String(body.timezone ?? "");
  if (!isValidTimeZone(timezone)) return bad("Pick a time zone.");

  const household = Number(body.household);
  const hasKids = body.has_kids;
  if (typeof hasKids !== "boolean") return bad("Let us know whether kids are at the table.");
  if (body.consent !== true) return bad("Tick the box to agree to texts. We can't send any without it.");

  try {
    const supabase = db();
    const now = new Date();

    const { data: reader, error } = await supabase
      .from("readers")
      .upsert(
        {
          phone,
          timezone,
          household: Number.isInteger(household) && household >= 1 && household <= 20 ? household : null,
          has_kids: hasKids,
          opt_in_at: now.toISOString(),
          opt_in_source: "web_signup",
          opt_in_text: CONSENT_TEXT,
          opt_in_ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
          opt_in_user_agent: req.headers.get("user-agent")?.slice(0, 400) ?? null,
          opted_out_at: null,
        },
        { onConflict: "phone" },
      )
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // Signing up twice in an hour doesn't send a second welcome text.
    const { count } = await supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("phone", phone)
      .eq("kind", "welcome")
      .neq("status", "blocked")
      .gte("created_at", new Date(now.getTime() - 60 * 60 * 1000).toISOString());
    if (count) return Response.json({ ok: true, readerId: reader.id });

    const result = await sendMessage({ to: phone, body: copy.welcome, kind: "welcome" });
    return Response.json({
      ok: true,
      simulated: result.status === "simulated",
      // Twilio error 21610: this number texted STOP before. They need to text START.
      needsStart: result.errorCode === 21610,
    });
  } catch (err) {
    console.error("signup failed", err);
    if (err instanceof ConfigError) return bad("Signups aren't open yet.", 503);
    return bad("Something went wrong on our end. Try again in a minute.", 500);
  }
}
