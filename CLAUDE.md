# Tonight — project brief

Tonight is a daily editorial dinner service delivered by text message.
One dish per weekday. Readers never need to visit a recipe website.

Daily flow per reader (in the reader's timezone):
- 8:00am: the issue — photo or short video, ~40 words, call to action.
- Reader replies COOK (later: taps a button) and picks a dinner time.
- 3:30pm: shopping list text.
- Backward-timed step texts so dinner lands at the chosen time.
- Each step links to a mobile cook page with a 6-second looping video.
- At the finish step, the dish splits into a kids ending and an adults ending.
- 8:00pm: rating text (LOVED / FINE / NOT AGAIN).

Stack: Next.js (App Router, TypeScript) on Vercel, Supabase (Postgres + Storage),
Twilio Messaging (SMS/MMS now, RCS later), Vercel Cron for scheduling.

Rules:
- Every outgoing message logs to a messages table.
- Honor STOP/HELP keywords; never text anyone without recorded opt-in.
- All times stored in UTC, shown in the reader's timezone.
- Mobile-first, fast, editorial typography. No clutter.
- Explain what you're doing in plain English before running commands.

## Where things live (for future sessions)

This repo (EditorialOS/Tonight) is the Tonight app only, at the top level.
`main` is the branch Vercel deploys.

- `supabase/migrations/` — database schema. One file per phase.
- `src/lib/copy.ts` — every word a reader receives by text. Edit copy here.
- `src/lib/send.ts` — the ONLY place that sends texts. It enforces opt-in,
  logs every message, and de-duplicates scheduled sends with `dedupe_key`.
- `src/lib/inbound.ts` — what happens when a reader texts us.
- `src/lib/issue.ts` — the 8am issue.
- `src/app/api/cron/tick/route.ts` — the scheduler entry point. Safe to call
  at any frequency (every minute is fine); it only sends what is due.
- `TESTING.md` — how to test each phase on a phone. Update it every phase.

## Design (decided with the owner; follow it)

- White background. One plain sans-serif (the system font: SF on iPhone).
  Monospace only for times and step numbers ("02 · 6:10 pm"), like the storyboard.
- One accent: dark teal `#0f5e5a` for primary buttons and outlines.
- Thin grey borders, 12px rounded cards and media. No serif type, cream/beige
  backgrounds, gradients, italics, or uppercase letter-spaced labels. It must not
  look AI-generated.
- Plain copy. Short sentences, no slogans.
- Tokens live in `src/app/globals.css`.

## Conventions

- Texts are never sent directly with the Twilio SDK. Always go through
  `sendMessage()` in `src/lib/send.ts`.
- STOP / START / HELP replies are sent by Twilio (Advanced Opt-Out on the
  Messaging Service), not by this app. The app records them and stays quiet.
- With no Twilio credentials, or `TWILIO_DRY_RUN=true`, nothing is sent:
  messages are logged with status `simulated`. The admin simulator uses this.
- Step column is `position` (not `order`, which is a reserved word in SQL).
- Run `npm test` and `npm run build` before committing. For flow changes, also
  `npm run e2e` against local Supabase (see the top of `tests/e2e.mjs`).
