-- Tonight · Phase 1 schema
--
-- How to apply on your hosted Supabase project:
--   Supabase dashboard → SQL Editor → New query → paste this whole file → Run.
-- It is safe to run once. (Running it twice will error on "already exists".)
--
-- Plain-English summary:
--   readers         people who signed up, with their recorded opt-in
--   dishes          one dish per weekday (publish_date is unique)
--   steps           the cook-page steps for a dish, in order
--   ingredients     what to buy (pantry = most people already have it)
--   reader_dinners  "this reader is cooking this dish at this time"
--   messages        every text in or out. Nothing is sent without a row here.
--
-- All times are timestamptz (stored in UTC). The reader's IANA timezone
-- (e.g. America/Los_Angeles) lives on readers.timezone.

-- ─── helpers ────────────────────────────────────────────────────────────────

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─── readers ────────────────────────────────────────────────────────────────

create table public.readers (
  id                uuid primary key default gen_random_uuid(),
  phone             text not null unique,            -- E.164, e.g. +14155550123
  timezone          text not null,                   -- IANA name
  household         smallint check (household between 1 and 20),
  has_kids          boolean not null default false,
  -- Consent record. A reader with opt_in_at = null is never texted.
  opt_in_at         timestamptz,
  opt_in_source     text,                            -- 'web_signup' | 'simulator'
  opt_in_text       text,                            -- the exact words they agreed to
  opt_in_ip         text,
  opt_in_user_agent text,
  -- Set when they text STOP (or similar). Cleared when they text START.
  opted_out_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger readers_touch before update on public.readers
  for each row execute function public.touch_updated_at();

-- ─── dishes ─────────────────────────────────────────────────────────────────

create table public.dishes (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  dek             text not null default '',          -- the ~40-word pitch
  hero_media_url  text,                              -- photo (or short MP4) sent with the 8am issue
  publish_date    date not null unique,              -- the weekday this dish goes out
  total_minutes   integer check (total_minutes > 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger dishes_touch before update on public.dishes
  for each row execute function public.touch_updated_at();

-- ─── steps ──────────────────────────────────────────────────────────────────

create table public.steps (
  id                     uuid primary key default gen_random_uuid(),
  dish_id                uuid not null references public.dishes (id) on delete cascade,
  position               integer not null,           -- 0, 1, 2 … (the spec's "order")
  title                  text not null,
  body                   text not null default '',
  minutes_before_dinner  integer check (minutes_before_dinner >= 0),
  timer_minutes          integer check (timer_minutes > 0),  -- shows a timer button on the cook page
  media_url              text,                       -- 6-second MP4 (or a photo)
  branch                 text not null default 'all' check (branch in ('all', 'kids', 'adults')),
  created_at             timestamptz not null default now(),
  -- Deferred so steps can be reordered inside one save without tripping over each other.
  constraint steps_dish_position_key unique (dish_id, position) deferrable initially deferred
);

-- ─── ingredients ────────────────────────────────────────────────────────────

create table public.ingredients (
  id        uuid primary key default gen_random_uuid(),
  dish_id   uuid not null references public.dishes (id) on delete cascade,
  position  integer not null default 0,
  name      text not null,
  quantity  text not null default '',
  pantry    boolean not null default false
);

create index ingredients_dish_idx on public.ingredients (dish_id, position);

-- ─── reader_dinners ─────────────────────────────────────────────────────────

create table public.reader_dinners (
  id           uuid primary key default gen_random_uuid(),
  reader_id    uuid not null references public.readers (id) on delete cascade,
  dish_id      uuid not null references public.dishes (id) on delete cascade,
  token        text not null unique,                 -- the private part of /cook/[token]
  dinner_time  timestamptz,                          -- when they want to eat (UTC)
  status       text not null default 'awaiting_time'
               check (status in ('awaiting_time', 'scheduled', 'cooked', 'cancelled')),
  rating       text check (rating in ('loved', 'fine', 'not_again')),
  rated_at     timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (reader_id, dish_id)
);

create index reader_dinners_reader_idx on public.reader_dinners (reader_id, created_at desc);

create trigger reader_dinners_touch before update on public.reader_dinners
  for each row execute function public.touch_updated_at();

-- ─── messages ───────────────────────────────────────────────────────────────

create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  direction   text not null check (direction in ('inbound', 'outbound')),
  reader_id   uuid references public.readers (id) on delete set null,
  phone       text not null,
  body        text not null default '',
  media_url   text,
  -- What the message was: issue, welcome, reply, test, twilio_auto (Twilio's STOP/HELP reply),
  -- or for inbound: cook, time, rate, stop, start, help, unknown.
  kind        text not null,
  -- queued → sent → delivered (from Twilio), or failed / undelivered,
  -- received (inbound), simulated (dry run), blocked (no opt-in), by_twilio.
  status      text not null,
  twilio_sid  text unique,
  error       text,
  dish_id     uuid references public.dishes (id) on delete set null,
  -- Scheduled sends set this (e.g. "issue:<dish>:<reader>") so a message can never go out twice.
  dedupe_key  text unique,
  sent_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index messages_created_idx on public.messages (created_at desc);
create index messages_phone_idx on public.messages (phone, created_at desc);
create index messages_reader_kind_idx on public.messages (reader_id, kind, created_at desc);

-- ─── save_dish: save a dish with its steps and ingredients in one go ────────
-- The admin page sends one JSON object. Either everything saves or nothing does.

create or replace function public.save_dish(payload jsonb)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id uuid := nullif(payload ->> 'id', '')::uuid;
begin
  if v_id is null then
    insert into dishes (title, dek, hero_media_url, publish_date, total_minutes)
    values (
      payload ->> 'title',
      coalesce(payload ->> 'dek', ''),
      nullif(payload ->> 'hero_media_url', ''),
      (payload ->> 'publish_date')::date,
      nullif(payload ->> 'total_minutes', '')::integer
    )
    returning id into v_id;
  else
    update dishes set
      title          = payload ->> 'title',
      dek            = coalesce(payload ->> 'dek', ''),
      hero_media_url = nullif(payload ->> 'hero_media_url', ''),
      publish_date   = (payload ->> 'publish_date')::date,
      total_minutes  = nullif(payload ->> 'total_minutes', '')::integer
    where id = v_id;
    if not found then
      raise exception 'Dish % not found', v_id;
    end if;
  end if;

  -- Steps: remove the ones that were deleted, then insert/update the rest in order.
  delete from steps
  where dish_id = v_id
    and id not in (
      select (s ->> 'id')::uuid
      from jsonb_array_elements(coalesce(payload -> 'steps', '[]'::jsonb)) s
      where nullif(s ->> 'id', '') is not null
    );

  insert into steps (id, dish_id, position, title, body, minutes_before_dinner, timer_minutes, media_url, branch)
  select
    coalesce(nullif(s ->> 'id', '')::uuid, gen_random_uuid()),
    v_id,
    (t.ord - 1)::integer,
    s ->> 'title',
    coalesce(s ->> 'body', ''),
    nullif(s ->> 'minutes_before_dinner', '')::integer,
    nullif(s ->> 'timer_minutes', '')::integer,
    nullif(s ->> 'media_url', ''),
    coalesce(nullif(s ->> 'branch', ''), 'all')
  from jsonb_array_elements(coalesce(payload -> 'steps', '[]'::jsonb)) with ordinality as t (s, ord)
  on conflict (id) do update set
    position              = excluded.position,
    title                 = excluded.title,
    body                  = excluded.body,
    minutes_before_dinner = excluded.minutes_before_dinner,
    timer_minutes         = excluded.timer_minutes,
    media_url             = excluded.media_url,
    branch                = excluded.branch
  where steps.dish_id = excluded.dish_id;

  -- Ingredients: nothing points at them, so replace the whole list.
  delete from ingredients where dish_id = v_id;

  insert into ingredients (dish_id, position, name, quantity, pantry)
  select
    v_id,
    (t.ord - 1)::integer,
    i ->> 'name',
    coalesce(i ->> 'quantity', ''),
    coalesce((i ->> 'pantry')::boolean, false)
  from jsonb_array_elements(coalesce(payload -> 'ingredients', '[]'::jsonb)) with ordinality as t (i, ord)
  where nullif(trim(i ->> 'name'), '') is not null;

  return v_id;
end;
$$;

-- ─── security ───────────────────────────────────────────────────────────────
-- Only the server (secret key) touches these tables. Row Level Security is on
-- with no policies, and the public roles are revoked, so the publishable key
-- used by the browser for uploads can't read or write any rows.

alter table public.readers        enable row level security;
alter table public.dishes         enable row level security;
alter table public.steps          enable row level security;
alter table public.ingredients    enable row level security;
alter table public.reader_dinners enable row level security;
alter table public.messages       enable row level security;

revoke all on public.readers, public.dishes, public.steps, public.ingredients,
              public.reader_dinners, public.messages
  from anon, authenticated;

grant all on public.readers, public.dishes, public.steps, public.ingredients,
             public.reader_dinners, public.messages
  to service_role;

revoke execute on function public.save_dish(jsonb) from public, anon, authenticated;
grant execute on function public.save_dish(jsonb) to service_role;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- ─── storage: one public bucket for photos and step videos ──────────────────
-- Public so phones can load media without logging in. Uploads need a signed
-- URL that only the admin page can get.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  52428800, -- 50 MB, the free-plan maximum per file
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime']
)
on conflict (id) do nothing;
