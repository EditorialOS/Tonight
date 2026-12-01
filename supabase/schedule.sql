-- Tonight · the scheduler (free, every minute)
--
-- Vercel's free plan only runs a cron once a day. This makes your Supabase
-- database call the site's scheduler every minute instead, at no cost.
-- It's safe to have both: nothing is ever sent twice.
--
-- Run this ONCE, after the site is deployed:
--   Supabase → SQL Editor → New query → paste → replace the two CAPITALIZED
--   values below → Run.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'tonight-tick',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-SITE-ADDRESS/api/cron/tick',
    headers := jsonb_build_object(
      'Authorization', 'Bearer YOUR_CRON_SECRET',
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- Is it running? (each should show a row every minute)
--   select status, start_time from cron.job_run_details order by start_time desc limit 5;
--   select status_code, content from net._http_response order by created desc limit 5;
--     200 = working. 401 = the secret doesn't match CRON_SECRET in Vercel.
--
-- To change the address or secret: run the unschedule line, then this file again.
-- To stop it:
--   select cron.unschedule('tonight-tick');
