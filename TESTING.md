# Testing Phase 1 on your phone

## A. Before Twilio is approved (test mode)

Nothing is really texted. Every message appears in **/admin → Message log** as
`simulated`.

| # | Do this | You should see |
|---|---|---|
| 1 | Open `/cook/demo` on your phone | The example dish. **Start cooking**, then one step per screen. Back and Next at the bottom. |
| 2 | On step 1, tap **Timer 2:00**, then **Next** | The countdown moves to the top bar ("Step 1 · 1:52"). Tap it to jump back. At zero the phone buzzes (Android) and beeps. |
| 3 | Go to step 5 | "One meal, two endings" note and a **Kids** tag on the media. |
| 4 | `/admin`, sign in, **New dish** dated today. Upload a photo and one step clip from your phone | Upload shows the thumbnail. **Save dish** says Saved. |
| 5 | **Preview** on that dish | The cook page with your photo and looping clip (no sound). |
| 6 | **Simulator** → **+ Test reader** → **Send the 8am issue** | A message bubble with your photo, title, pitch and "Reply COOK". |
| 7 | Tap **COOK** | "Good. What time do you want to eat?" |
| 8 | Type a time ~2 hours from now, like `7:30` | "Dinner at 7:30pm. Start cooking by …" plus a link. |
| 9 | Tap the link | Your dish's cook page, with each step's clock time (e.g. "03 · 7:05 pm"). |
| 10 | Tap **LOVED** in the simulator | "Noted: loved." |
| 11 | Tap **STOP**, then **COOK** | Twilio's unsubscribe reply (marked "sent by Twilio"), then nothing for COOK. **START** turns it back on. |
| 12 | Sign up on `/` with your real number | "You're signed up." The welcome text shows in the message log as `simulated`. |

## B. After Twilio is approved (real texts)

Set `TWILIO_DRY_RUN=false` in Vercel and redeploy first (SETUP.md step 6).

| # | Do this | You should see |
|---|---|---|
| 1 | Sign up on `/` with your number | A welcome text within seconds. |
| 2 | `/admin` → your dish → **Send…** → **Test** | A picture message (MMS) with the photo and "Reply COOK". |
| 3 | Reply `COOK` | "What time do you want to eat?" |
| 4 | Reply `6:30` (or any later time today) | Dinner confirmation with your cook link. |
| 5 | Open the link and cook | Clips autoplay silently and loop; the screen stays awake. |
| 6 | Reply `LOVED` | "Noted: loved." In admin, the log shows the reply. |
| 7 | Reply `HELP` | One reply, from Twilio, with your support email. |
| 8 | Reply `STOP`, then `COOK`, then `START` | Unsubscribe confirmation; no answer to COOK; welcome back on START. |
| 9 | Message log in `/admin` | Your outgoing texts move from `queued`/`accepted` to `delivered`. |
| 10 | Tomorrow at 8am | The issue arrives on its own (needs a dish dated tomorrow and the scheduler from SETUP.md step 3). |

## If something's off

- **No text arrives**: check the message log. `blocked` means that number never
  opted in; `failed` shows Twilio's error code (21610 = that phone texted STOP;
  30034 = 10DLC not approved yet).
- **Replies to your texts do nothing**: the Twilio webhook URL must be exactly
  `https://yourdomain.com/api/twilio/inbound`. Vercel → Logs shows `403` if the
  address Twilio calls doesn't match your site.
- **No 8am issue**: is there a dish dated today? Run the check query in
  SETUP.md step 3.
- **Uploads fail**: `SUPABASE_PUBLISHABLE_KEY` is missing, or the migration didn't
  run (it creates the `media` bucket).

## For Claude Code (next sessions)

- `npm test`: unit tests (time parsing, keywords, time zones, copy).
- `npm run e2e`: the whole flow against a local Supabase in Docker, about 50
  checks. Instructions are at the top of `tests/e2e.mjs`. It refuses to run against
  a non-local database because it wipes the tables.
- `npm run build`: must pass before committing.
