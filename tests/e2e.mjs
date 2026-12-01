// End-to-end test of the whole Phase 1 flow, against a LOCAL Supabase.
//
// It wipes every table first, so it refuses to run against anything but
// localhost. How to run (needs Docker):
//   npx supabase start            # local database + storage
//   npx supabase migration up     # apply supabase/migrations
//   # .env.local: local SUPABASE_* keys, SITE_URL=http://localhost:3000,
//   #   ADMIN_PASSWORD, CRON_SECRET, TWILIO_DRY_RUN=true, TWILIO_AUTH_TOKEN=any-test-value
//   npm run build && npm start    # in another terminal
//   npm run e2e
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json");
const twilio = require("twilio");
const { createClient } = require("@supabase/supabase-js");
const fs = require("node:fs");

const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(/=(.*)/s).slice(0, 2)),
);
const BASE = "http://localhost:3000";
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.SUPABASE_URL ?? "")) {
  console.error("Refusing to run: SUPABASE_URL in .env.local is not a local database. This test deletes all data.");
  process.exit(1);
}
if (env.TWILIO_DRY_RUN !== "true") {
  console.error("Refusing to run: set TWILIO_DRY_RUN=true in .env.local so no real texts go out.");
  process.exit(1);
}
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

let failures = 0;
const check = (name, cond, extra) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${!cond && extra !== undefined ? "  → " + JSON.stringify(extra) : ""}`);
  if (!cond) failures++;
};
const json = async (res) => ({ status: res.status, body: await res.json().catch(() => null) });

// clean slate
for (const t of ["messages", "reader_dinners", "ingredients", "steps", "dishes", "readers"]) {
  await db.from(t).delete().neq("id", "00000000-0000-0000-0000-000000000000");
}

// ── signup ──
// The reader lives in whichever time zone is between 8 and 11am right now, so the issue is due.
const dueZone = ["Pacific/Kiritimati", "Pacific/Auckland", "Asia/Kamchatka", "Australia/Brisbane", "Asia/Tokyo", "Asia/Bangkok", "Asia/Dubai", "Europe/Berlin", "Atlantic/Azores", "America/Sao_Paulo", "America/New_York", "America/Denver", "America/Los_Angeles", "Pacific/Honolulu"]
  .find((tz) => { const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date())); return h >= 8 && h < 11; });
if (!dueZone) { console.error("No test time zone is between 8 and 11am right now; try again in an hour."); process.exit(1); }
const TZ = dueZone;
const PHONE = "+14155552671";
let r = await json(await fetch(`${BASE}/api/signup`, {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ phone: "(415) 555-2671", timezone: TZ, household: 3, has_kids: true, consent: true }),
}));
check("signup ok + simulated", r.status === 200 && r.body.simulated === true, r);
r = await json(await fetch(`${BASE}/api/signup`, {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ phone: "(415) 555-2671", timezone: TZ, household: 3, has_kids: true, consent: false }),
}));
check("signup without consent rejected", r.status === 400, r);
r = await json(await fetch(`${BASE}/api/signup`, {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ phone: "12345", timezone: TZ, household: 3, has_kids: true, consent: true }),
}));
check("bad phone rejected", r.status === 400, r);
const { data: reader } = await db.from("readers").select("*").eq("phone", PHONE).single();
check("reader stored with consent text", reader?.opt_in_at && reader.opt_in_text?.includes("STOP"), reader);
const { data: welcome } = await db.from("messages").select("*").eq("phone", PHONE).eq("kind", "welcome");
check("welcome logged once", welcome?.length === 1 && welcome[0].status === "simulated", welcome);
// re-signup within the hour: no second welcome
await fetch(`${BASE}/api/signup`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ phone: PHONE, timezone: TZ, household: 3, has_kids: true, consent: true }) });
const { count: welcomes } = await db.from("messages").select("id", { count: "exact", head: true }).eq("phone", PHONE).eq("kind", "welcome");
check("no duplicate welcome on re-signup", welcomes === 1, welcomes);

// ── admin login ──
let res = await fetch(`${BASE}/api/admin/login`, { method: "POST", body: new URLSearchParams({ password: "nope" }), redirect: "manual" });
check("wrong password rejected", res.status === 303 && res.headers.get("location").includes("error=wrong"));
res = await fetch(`${BASE}/api/admin/login`, { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }), redirect: "manual" });
const cookie = res.headers.get("set-cookie")?.split(";")[0];
check("admin login sets cookie", res.status === 303 && cookie?.startsWith("tonight_admin="), res.status);
const A = { cookie, "content-type": "application/json" };
check("admin API refuses without cookie", (await fetch(`${BASE}/api/admin/simulate`)).status === 401);
check("admin page loads", (await fetch(`${BASE}/admin`, { headers: { cookie } })).status === 200);

// ── upload (browser path: signed URL + publishable key) ──
r = await json(await fetch(`${BASE}/api/admin/upload-url`, { method: "POST", headers: A, body: JSON.stringify({ contentType: "image/png" }) }));
check("upload url issued", r.status === 200 && r.body.token && r.body.publishableKey, r);
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const browser = createClient(r.body.supabaseUrl, r.body.publishableKey, { auth: { persistSession: false } });
const up = await browser.storage.from("media").uploadToSignedUrl(r.body.path, r.body.token, new Blob([png], { type: "image/png" }), { contentType: "image/png" });
check("upload via signed url", !up.error, up.error);
const pub = await fetch(r.body.publicUrl);
check("uploaded file is public", pub.status === 200 && pub.headers.get("content-type")?.includes("image/png"), pub.status);
const heroUrl = r.body.publicUrl;
r = await json(await fetch(`${BASE}/api/admin/upload-url`, { method: "POST", headers: A, body: JSON.stringify({ contentType: "application/pdf" }) }));
check("non-media upload refused", r.status === 400);

// ── save dish ──
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const dishInput = {
  title: "Crispy gnocchi", dek: "Forty words about gnocchi.", hero_media_url: heroUrl, publish_date: today, total_minutes: "30",
  steps: [
    { key: "a", title: "Heat the pan", body: "Hot.", minutes_before_dinner: "30", timer_minutes: "2", media_url: "", branch: "all" },
    { key: "b", title: "Crisp", body: "Gold.", minutes_before_dinner: "28", timer_minutes: "", media_url: "", branch: "all" },
    { key: "c", title: "Kids bowls", body: "Butter.", minutes_before_dinner: "5", timer_minutes: "", media_url: "", branch: "kids" },
    { key: "d", title: "Grown-ups", body: "Chili.", minutes_before_dinner: "0", timer_minutes: "", media_url: "", branch: "adults" },
  ],
  ingredients: [{ key: "i1", name: "gnocchi", quantity: "2 packs", pantry: false }, { key: "i2", name: "olive oil", quantity: "", pantry: true }],
};
r = await json(await fetch(`${BASE}/api/admin/dishes`, { method: "POST", headers: A, body: JSON.stringify(dishInput) }));
check("dish saved, steps come back with ids", r.status === 200 && r.body.dish.steps.length === 4 && r.body.dish.steps.every((s) => s.id), r);
const dishId = r.body.id;
// second save of the returned dish (the bug we fixed): updates, doesn't duplicate
const again = { ...r.body.dish, title: "Crispy gnocchi, burst tomatoes", steps: [r.body.dish.steps[1], r.body.dish.steps[0], ...r.body.dish.steps.slice(2)] };
r = await json(await fetch(`${BASE}/api/admin/dishes`, { method: "POST", headers: A, body: JSON.stringify(again) }));
check("re-save updates same dish + reorders", r.status === 200 && r.body.id === dishId && r.body.dish.steps[0].title === "Crisp", r);
r = await json(await fetch(`${BASE}/api/admin/dishes`, { method: "POST", headers: A, body: JSON.stringify({ ...dishInput, title: "Dupe" }) }));
check("second dish on same date refused", r.status === 409, r);
check("editor page loads", (await fetch(`${BASE}/admin/dishes/${dishId}`, { headers: { cookie } })).status === 200);
check("preview page loads", (await fetch(`${BASE}/admin/dishes/${dishId}/preview`, { headers: { cookie } })).status === 200);

// ── scheduler ──
res = await fetch(`${BASE}/api/cron/tick`);
check("cron refuses without secret", res.status === 401);
r = await json(await fetch(`${BASE}/api/cron/tick`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } }));
check("cron sends due issue", r.status === 200 && r.body.issue.simulated === 1, r.body);
r = await json(await fetch(`${BASE}/api/cron/tick`, { method: "POST", headers: { authorization: `Bearer ${env.CRON_SECRET}` } }));
check("cron never double-sends", r.status === 200 && r.body.issue.duplicate === 1 && r.body.issue.simulated === 0, r.body);
const { data: issue } = await db.from("messages").select("*").eq("phone", PHONE).eq("kind", "issue").single();
check("issue has photo + COOK prompt", issue.media_url === heroUrl && issue.body.includes("Reply COOK"), issue);

// ── texting via the real Twilio webhook (signed) ──
const sign = (url, params) => twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN, url, params);
let sid = 0;
async function text(body, from = PHONE) {
  const params = { From: from, Body: body, MessageSid: `SMtest${++sid}`, NumMedia: "0" };
  const url = `${env.SITE_URL}/api/twilio/inbound`;
  const res = await fetch(`${BASE}/api/twilio/inbound`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": sign(url, params) },
    body: new URLSearchParams(params),
  });
  const { data } = await db.from("messages").select("body, kind, status").eq("phone", from).eq("direction", "outbound").order("created_at", { ascending: false }).limit(1);
  return { status: res.status, xml: await res.text(), last: data?.[0] };
}
res = await fetch(`${BASE}/api/twilio/inbound`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": "bad" }, body: "From=%2B1&Body=COOK" });
check("webhook rejects bad signature", res.status === 403);

let t = await text("COOK");
check("COOK → asks for a time", t.status === 200 && t.xml.includes("<Response>") && t.last.body.startsWith("Good. What time"), t);
const localHour = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
const futureTime = `${Math.min(localHour + 2, 23)}:30`;
t = await text(futureTime);
check(`"${futureTime}" → scheduled with cook link`, t.last.body.startsWith("Dinner at") && t.last.body.includes("/cook/"), t.last);
const token = t.last.body.match(/\/cook\/([A-Za-z0-9_-]+)/)?.[1];
const { data: dinner } = await db.from("reader_dinners").select("*").eq("token", token).single();
check("dinner stored in UTC, status scheduled", dinner?.status === "scheduled" && dinner.dinner_time, dinner);
t = await text("COOK");
check("COOK again → already set", t.last.body.startsWith("You're set for"), t.last);
t = await text("6am");
check("past time → told it passed", t.last.body.includes("has already passed"), t.last);

res = await fetch(`${BASE}/cook/${token}`);
const html = await res.text();
check("cook page loads for token", res.status === 200 && html.includes("Crispy gnocchi, burst tomatoes"), res.status);
check("cook page includes kids branch (reader has kids)", html.includes("Kids bowls"));
res = await fetch(`${BASE}/cook/${token}?step=2`);
check("cook page opens at a step", res.status === 200);

t = await text("Loved it!");
const { data: rated } = await db.from("reader_dinners").select("rating, status").eq("token", token).single();
check("LOVED → rating saved", rated.rating === "loved" && rated.status === "cooked" && t.last.body.startsWith("Noted: loved"), { rated, last: t.last });

t = await text("what is this");
check("unknown → help-ish fallback", t.last.body.startsWith("Reply COOK"), t.last);

t = await text("HELP");
check("HELP → app stays quiet, Twilio's reply logged", t.last.kind === "twilio_auto" && t.last.status === "by_twilio", t.last);

// duplicate webhook (Twilio retry) is ignored
const before = (await db.from("messages").select("id", { count: "exact", head: true }).eq("phone", PHONE)).count;
{
  const params = { From: PHONE, Body: "COOK", MessageSid: "SMtest1", NumMedia: "0" };
  await fetch(`${BASE}/api/twilio/inbound`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": sign(`${env.SITE_URL}/api/twilio/inbound`, params) }, body: new URLSearchParams(params) });
}
const after = (await db.from("messages").select("id", { count: "exact", head: true }).eq("phone", PHONE)).count;
check("Twilio retry of same MessageSid ignored", before === after, { before, after });

t = await text("STOP");
const { data: stopped } = await db.from("readers").select("opted_out_at").eq("phone", PHONE).single();
check("STOP → opted out", Boolean(stopped.opted_out_at), stopped);
const outBefore = (await db.from("messages").select("id", { count: "exact", head: true }).eq("phone", PHONE).eq("direction", "outbound")).count;
await text("COOK");
const outAfter = (await db.from("messages").select("id", { count: "exact", head: true }).eq("phone", PHONE).eq("direction", "outbound")).count;
check("after STOP, COOK gets no reply", outBefore === outAfter, { outBefore, outAfter });
r = await json(await fetch(`${BASE}/api/admin/send-issue`, { method: "POST", headers: A, body: JSON.stringify({ dishId, phone: PHONE }) }));
check("admin test send to opted-out number is blocked", r.status === 400 && r.body.blocked === 1, r);
await text("START");
const { data: restarted } = await db.from("readers").select("opted_out_at").eq("phone", PHONE).single();
check("START → opted back in", restarted.opted_out_at === null, restarted);

// stranger texts us
t = await text("COOK", "+14155550199");
check("stranger → told to sign up (one reply)", t.last.body.includes("Sign up at"), t.last);
r = await json(await fetch(`${BASE}/api/admin/send-issue`, { method: "POST", headers: A, body: JSON.stringify({ dishId, phone: "+14155550199" }) }));
check("admin send to non-opted-in number blocked", r.status === 400, r);

// ── status callback ──
await db.from("messages").update({ twilio_sid: "SMstatus1", status: "sent" }).eq("id", issue.id);
async function status(s) {
  const params = { MessageSid: "SMstatus1", MessageStatus: s };
  return fetch(`${BASE}/api/twilio/status`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": sign(`${env.SITE_URL}/api/twilio/status`, params) }, body: new URLSearchParams(params) });
}
await status("delivered");
await status("sent"); // late, out of order
const { data: st } = await db.from("messages").select("status").eq("id", issue.id).single();
check("status callback: delivered not overwritten by late 'sent'", st.status === "delivered", st);

// ── simulator ──
r = await json(await fetch(`${BASE}/api/admin/simulate`, { method: "POST", headers: A, body: JSON.stringify({ action: "create_reader", timezone: TZ, has_kids: false }) }));
check("simulator reader created", r.status === 200 && r.body.reader.phone.startsWith("+1555"), r);
const simPhone = r.body.reader.phone;
r = await json(await fetch(`${BASE}/api/admin/simulate`, { method: "POST", headers: A, body: JSON.stringify({ action: "issue", phone: simPhone }) }));
check("simulator: issue in thread", r.status === 200 && r.body.thread.at(-1).kind === "issue", r.body);
r = await json(await fetch(`${BASE}/api/admin/simulate`, { method: "POST", headers: A, body: JSON.stringify({ action: "text", phone: simPhone, body: `COOK ${futureTime}` }) }));
const simLast = r.body.thread.at(-1);
check("simulator: COOK + time in one text", simLast.body.startsWith("Dinner at"), simLast);
const simToken = simLast.body.match(/\/cook\/([A-Za-z0-9_-]+)/)?.[1];
const simHtml = await (await fetch(`${BASE}/cook/${simToken}`)).text();
check("no-kids reader's cook page skips kids branch", !simHtml.includes("Kids bowls") && simHtml.includes("Grown-ups"));
const cronRun = await json(await fetch(`${BASE}/api/cron/tick`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } }));
const { count: simIssues } = await db.from("messages").select("id", { count: "exact", head: true }).eq("phone", simPhone).eq("kind", "issue");
check("cron skips simulator readers", simIssues === 1, { simIssues, cron: cronRun.body });
r = await json(await fetch(`${BASE}/api/admin/simulate`, { method: "POST", headers: A, body: JSON.stringify({ action: "reset", phone: simPhone }) }));
check("simulator reset", r.status === 200 && r.body.thread.length === 0);

// every outbound message has a log row with a status
const { data: allOut } = await db.from("messages").select("status").eq("direction", "outbound");
check("every outbound text is logged with a status", allOut.length > 0 && allOut.every((m) => m.status), allOut.length);

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
