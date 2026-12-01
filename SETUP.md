# Setup: from code to a working text on your phone

About an hour of clicking, plus waiting for Twilio approval. You can do steps 1–4
today and demo everything with the **simulator** while Twilio reviews you.

Where the code is: GitHub repo `EditorialOS/Tonight`, branch `main`.

---

## 1. Supabase (database + photo/video storage)

1. Go to [supabase.com](https://supabase.com) → **New project**. Name it `tonight`.
   Pick the region closest to you. Save the database password somewhere (you won't
   need it for this app, but Supabase asks for it).
2. When it's ready: **SQL Editor** → **New query**. Open
   `supabase/migrations/20261130000000_phase1.sql` on GitHub, copy all of it,
   paste, click **Run**. You should see "Success. No rows returned."
3. Check: **Table Editor** shows six tables (readers, dishes, steps, ingredients,
   reader_dinners, messages), and **Storage** shows a bucket called `media`.
4. **Project Settings → API Keys**. Keep this tab open; you need three values:
   - **Project URL** (looks like `https://abcd1234.supabase.co`) → `SUPABASE_URL`
   - **Publishable key** (`sb_publishable_…`) → `SUPABASE_PUBLISHABLE_KEY`
   - **Secret key** (`sb_secret_…`, click to reveal) → `SUPABASE_SECRET_KEY`

   If your dashboard shows the older "anon" and "service_role" keys instead, those
   work too: anon goes in the publishable slot, service_role in the secret slot.

The secret key can read and change everything. It only ever goes into Vercel, never
into a chat, email, or the code.

## 2. Vercel (the website)

1. [vercel.com](https://vercel.com) → **Add New → Project** → import
   `EditorialOS/Tonight` from GitHub. Framework should say Next.js on its own.
   (If Vercel can't see the repo, click **Adjust GitHub App Permissions** and give
   it access to the EditorialOS organization.)
2. Open **Environment Variables** and add these (names exactly as written):

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | from step 1.4 |
   | `SUPABASE_PUBLISHABLE_KEY` | from step 1.4 |
   | `SUPABASE_SECRET_KEY` | from step 1.4 |
   | `ADMIN_PASSWORD` | make one up; long is good |
   | `CRON_SECRET` | any long random string (a password generator is fine) |
   | `SUPPORT_EMAIL` | the email readers can write to |
   | `ADMIN_PHONE` | your mobile, like `+14155550123` (optional) |
   | `TWILIO_DRY_RUN` | `true` for now |

   `SITE_URL` is optional until you add your own domain (step 5); without it the app
   uses your `*.vercel.app` address.
3. **Deploy**.

Check: open `https://YOUR-PROJECT.vercel.app` on your phone. You should see the
signup page. `…/cook/demo` shows the example cook page. `…/admin` asks for your
password.

**Any time you change an environment variable, redeploy** (Deployments → ⋯ →
Redeploy) for it to take effect.

## 3. The scheduler (sends the 8am issue)

Vercel's free plan only allows a cron that runs once a day, and an exact 8am in
every time zone needs more than that. The free fix is to let Supabase call the site
every minute:

1. Open `supabase/schedule.sql` on GitHub and copy it.
2. Supabase → **SQL Editor** → **New query** → paste.
3. Replace `https://YOUR-SITE-ADDRESS` with your site (e.g.
   `https://tonight-abc.vercel.app`) and `YOUR_CRON_SECRET` with the same
   `CRON_SECRET` you put in Vercel. **Run**.
4. A minute later, run this to check:
   `select status_code, content from net._http_response order by created desc limit 3;`
   `200` means it's working. `401` means the secret doesn't match.

`vercel.json` also has a once-a-day backup run at 16:00 UTC. It's harmless
alongside the Supabase scheduler; nothing is ever sent twice. If you upgrade to
Vercel Pro later, you can change its schedule to `* * * * *` and skip the Supabase
scheduler.

## 4. Try it before Twilio approves you

1. `…/admin` → sign in → **New dish**. Set **Goes out on** to today, add a photo,
   three or four steps, and a short clip on at least one step. **Save dish**.
2. **Preview** shows the cook page exactly as readers will see it.
3. **Simulator** → **+ Test reader** → **Send the 8am issue** → tap **COOK** →
   type a time a couple of hours from now → tap the link in the reply. Cook through
   it on your phone. Tap **LOVED**.

Nothing is texted in this mode; every message shows up in the admin message log as
`simulated`. This is your Sunset demo.

## 5. Your own domain (needed for Twilio and RCS approval)

Vercel → your project → **Settings → Domains** → add `yourdomain.com` and follow
the DNS instructions. Then set `SITE_URL` to `https://yourdomain.com` and redeploy.
Update the address in the Supabase scheduler too (run the `unschedule` line at the
bottom of `schedule.sql`, then the file again with the new address).

## 6. Twilio (real texts)

This needs a paid account and an approved A2P 10DLC registration. Start it early;
approval has no fixed timeline.

1. **Buy a number**: Phone Numbers → Buy a number → a local US number with SMS + MMS.
2. **Messaging Service**: Messaging → Services → Create. Name it Tonight. Add your
   number to its **Sender Pool**.
3. **Incoming texts**: in the service, **Integration** → "Send a webhook" →
   Request URL `https://yourdomain.com/api/twilio/inbound`, method **POST**.
4. **STOP / HELP replies**: in the service, **Opt-Out Management** → turn on
   **Advanced Opt-Out**, and paste these (Twilio sends them; the app stays quiet so
   readers never get two answers):
   - STOP: `Tonight: you're unsubscribed and won't get more texts. Reply START to come back.`
   - START: `Tonight: welcome back. Weekday dinners resume at 8am. Msg & data rates may apply. Reply HELP for help, STOP to cancel.`
   - HELP: `Tonight: one weekday dinner by text. Reply COOK to cook today's dish. Questions: YOUR-EMAIL. Msg & data rates may apply. Reply STOP to cancel.`
5. **A2P 10DLC**: Messaging → Regulatory compliance → register your brand (sole
   proprietor is fine), then a campaign on the Tonight Messaging Service. Useful
   answers:
   - **Use case**: Marketing (or Mixed). **Description**: "Tonight sends subscribers one
     dinner recipe each weekday at 8am. Subscribers who reply COOK receive cooking
     reminders and a link to step-by-step instructions."
   - **How users opt in**: "Users enter their mobile number on https://yourdomain.com
     and check an unchecked consent box that states the program name, message
     frequency, that message and data rates may apply, and HELP/STOP instructions.
     Terms: https://yourdomain.com/terms. Privacy: https://yourdomain.com/privacy."
   - **Sample messages** (copy from the simulator), e.g.
     `TONIGHT · Tuesday  Crispy gnocchi, fennel, lemon  The pan does the work… Reply COOK to make it (35 min).`
     and `Dinner at 6:30pm. Start cooking by 5:55pm. One step at a time: https://yourdomain.com/cook/…`
   - Check **embedded links** and **MMS/media** as yes.
6. When the campaign is approved, add to Vercel: `TWILIO_ACCOUNT_SID`,
   `TWILIO_AUTH_TOKEN` (Console home, Account Info), `TWILIO_MESSAGING_SERVICE_SID`
   (starts `MG`, on the service page), `TWILIO_PHONE_NUMBER` (`+1…`). Change
   `TWILIO_DRY_RUN` to `false`. Redeploy.

Then follow `TESTING.md`, part B.

The Terms and Privacy pages are templates written to match what carriers check for.
They are not legal advice; have someone qualified read them before launch.
