# Tonight

A daily dinner by text message. Every weekday at 8am a reader gets one dish. They
reply COOK and a dinner time, and get a link to a mobile cook page: one step per
screen, each with a 6-second looping clip.

**Phase 1 (built):** signup page, admin for dishes, cook page, Twilio
texting (COOK, times, LOVED/FINE/NOT AGAIN, STOP/HELP), the 8am issue, and a text
simulator for demos before Twilio approves the number.

- **SETUP.md**: create Supabase and Vercel, connect Twilio.
- **TESTING.md**: what to try on your phone, and what you should see.
- **CLAUDE.md**: the project brief, and where things are in the code.

## Pages

| Address | What it is |
|---|---|
| `/` | Signup (also the public site carriers review) |
| `/cook/demo` | Example cook page, no setup needed |
| `/cook/[token]` | A reader's private cook page |
| `/admin` | Dishes, send controls, message log |
| `/admin/simulator` | Text with the system without sending real texts |
| `/terms`, `/privacy` | Required for A2P 10DLC registration |
