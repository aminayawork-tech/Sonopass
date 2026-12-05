-- Tap analytics (anonymous): screen views and tap positions, plus in-app purchases for the admin
-- dashboard at /admin/heatmap. Nothing here is linked to a user account: rows carry a random install ID.
-- Run this once in Supabase → SQL Editor.

create table if not exists public.analytics_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  day date not null default (now() at time zone 'utc')::date,
  platform text not null check (platform in ('web', 'ios', 'android')),
  env text not null default 'prod' check (env in ('prod', 'test')),
  install_id text not null,
  session_id text not null,
  screen text not null,
  kind text not null check (kind in ('view', 'tap')),
  -- Tap position: x as a fraction of the screen width; y in CSS pixels from the top of the scrolled
  -- content ('content' layer) or from the top of the screen for fixed bars ('fixed' layer)
  x real,
  y real,
  layer text check (layer in ('content', 'fixed')),
  vw smallint,
  vh smallint
);
create index if not exists analytics_events_day_idx on public.analytics_events (platform, env, day, screen);

create table if not exists public.purchases (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  day date not null default (now() at time zone 'utc')::date,
  platform text not null check (platform in ('ios', 'android')),
  env text not null default 'prod' check (env in ('prod', 'test')),
  install_id text not null,
  product_id text not null,
  price numeric(10, 2),
  currency text,
  is_test boolean not null default false
);
create index if not exists purchases_day_idx on public.purchases (platform, day);

alter table public.analytics_events enable row level security;
alter table public.purchases enable row level security;

-- Anyone using the app may add rows (anonymous); only admins can read them or mark test purchases
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins a where a.user_id = auth.uid());
$$;

drop policy if exists "anyone adds events" on public.analytics_events;
create policy "anyone adds events" on public.analytics_events for insert to anon, authenticated with check (true);
drop policy if exists "admins read events" on public.analytics_events;
create policy "admins read events" on public.analytics_events for select to authenticated using (public.is_admin());

drop policy if exists "anyone adds purchases" on public.purchases;
create policy "anyone adds purchases" on public.purchases for insert to anon, authenticated with check (is_test = false);
drop policy if exists "admins read purchases" on public.purchases;
create policy "admins read purchases" on public.purchases for select to authenticated using (public.is_admin());
drop policy if exists "admins mark test purchases" on public.purchases;
create policy "admins mark test purchases" on public.purchases for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Per-screen totals for one day (keeps the dashboard fast without downloading every event)
create or replace function public.analytics_screens(p_platform text, p_env text, p_day date)
returns table (screen text, sessions bigint, views bigint, taps bigint)
language sql stable security definer set search_path = public as $$
  select e.screen,
         count(distinct e.session_id) as sessions,
         count(*) filter (where e.kind = 'view') as views,
         count(*) filter (where e.kind = 'tap') as taps
  from analytics_events e
  where public.is_admin() and e.platform = p_platform and e.env = p_env and e.day = p_day
  group by e.screen
  order by views desc, taps desc;
$$;
