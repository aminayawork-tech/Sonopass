-- Analytics dashboard v2: named events (paywall funnel, finished study sessions), website traffic
-- sources, and summary functions for the /admin/heatmap overview. Run once in Supabase → SQL Editor,
-- after 20261205000000_tap_analytics.sql.

alter table public.analytics_events add column if not exists name text;
alter table public.analytics_events add column if not exists detail text;
alter table public.analytics_events add column if not exists ref text;
alter table public.analytics_events drop constraint if exists analytics_events_kind_check;
alter table public.analytics_events add constraint analytics_events_kind_check check (kind in ('view', 'tap', 'event'));
create index if not exists analytics_events_session_idx on public.analytics_events (platform, env, session_id, created_at);

-- Admins can clear a day of test noise
drop policy if exists "admins delete events" on public.analytics_events;
create policy "admins delete events" on public.analytics_events for delete to authenticated using (public.is_admin());

-- Everything the Overview cards need, in one call
create or replace function public.analytics_overview(p_platform text, p_env text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m_start date := date_trunc('month', now() at time zone 'utc')::date;
  prev_start date := (date_trunc('month', now() at time zone 'utc') - interval '1 month')::date;
  day_n int := extract(day from now() at time zone 'utc')::int;
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  select jsonb_build_object(
    'first_day', (select min(day) from analytics_events where platform = p_platform and env = p_env),
    'sessions_month', (select count(distinct session_id) from analytics_events where platform = p_platform and env = p_env and day >= m_start),
    'sessions_prev', (select count(distinct session_id) from analytics_events where platform = p_platform and env = p_env and day >= prev_start and day < prev_start + day_n),
    'views_month', (select count(*) from analytics_events where platform = p_platform and env = p_env and day >= m_start and kind = 'view'),
    'taps_month', (select count(*) from analytics_events where platform = p_platform and env = p_env and day >= m_start and kind = 'tap'),
    'views_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'views', v) order by m), '[]'::jsonb)
      from (
        select date_trunc('month', day) as m, count(*) as v from analytics_events
        where platform = p_platform and env = p_env and kind = 'view' and day >= (m_start - interval '5 months')
        group by 1
      ) t
    ),
    'sessions_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d, 'sessions', s) order by d), '[]'::jsonb)
      from (
        select day as d, count(distinct session_id) as s from analytics_events
        where platform = p_platform and env = p_env and day >= (now() at time zone 'utc')::date - 29
        group by day
      ) t
    ),
    'top_pages', (
      select coalesce(jsonb_agg(jsonb_build_object('screen', screen, 'views', v) order by v desc), '[]'::jsonb)
      from (
        select screen, count(*) as v from analytics_events
        where platform = p_platform and env = p_env and kind = 'view'
        group by screen order by v desc limit 20
      ) t
    ),
    'paywall', (
      select jsonb_build_object(
        'views', count(*) filter (where name = 'paywall_view'),
        'unlock', count(*) filter (where name = 'paywall_unlock'),
        'purchased', count(*) filter (where name = 'paywall_purchase'),
        'dismissed', count(*) filter (where name = 'paywall_dismiss'))
      from analytics_events where platform = p_platform and env = p_env and kind = 'event'
    ),
    'paywall_triggers', (
      select coalesce(jsonb_agg(jsonb_build_object('trigger', detail, 'views', v) order by v desc), '[]'::jsonb)
      from (
        select detail, count(*) as v from analytics_events
        where platform = p_platform and env = p_env and kind = 'event' and name = 'paywall_view'
        group by detail order by v desc limit 10
      ) t
    ),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('source', ref, 'sessions', v) order by v desc), '[]'::jsonb)
      from (
        select ref, count(distinct session_id) as v from analytics_events
        where platform = p_platform and env = p_env and kind = 'view' and ref is not null
          and day >= (now() at time zone 'utc')::date - 29
        group by ref order by v desc limit 20
      ) t
    )
  ) into result;
  return result;
end;
$$;

-- Everything the Day section needs
create or replace function public.analytics_day(p_platform text, p_env text, p_day date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  select jsonb_build_object(
    'sessions', (select count(distinct session_id) from analytics_events where platform = p_platform and env = p_env and day = p_day),
    'views', (select count(*) from analytics_events where platform = p_platform and env = p_env and day = p_day and kind = 'view'),
    'taps', (select count(*) from analytics_events where platform = p_platform and env = p_env and day = p_day and kind = 'tap'),
    'paywall', (
      select jsonb_build_object(
        'views', count(*) filter (where name = 'paywall_view'),
        'unlock', count(*) filter (where name = 'paywall_unlock'),
        'purchased', count(*) filter (where name = 'paywall_purchase'),
        'dismissed', count(*) filter (where name = 'paywall_dismiss'))
      from analytics_events where platform = p_platform and env = p_env and day = p_day and kind = 'event'
    ),
    'top_trigger', (
      select jsonb_build_object('trigger', detail, 'views', count(*)) from analytics_events
      where platform = p_platform and env = p_env and day = p_day and kind = 'event' and name = 'paywall_view'
      group by detail order by count(*) desc limit 1
    ),
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object('what', detail, 'count', c) order by c desc), '[]'::jsonb)
      from (
        select detail, count(*) as c from analytics_events
        where platform = p_platform and env = p_env and day = p_day and kind = 'event' and name = 'session_done'
        group by detail
      ) t
    ),
    'journeys', (
      select coalesce(jsonb_agg(screens order by started desc), '[]'::jsonb)
      from (
        select min(created_at) as started, jsonb_agg(screen order by created_at) as screens
        from analytics_events
        where platform = p_platform and env = p_env and day = p_day and kind = 'view'
        group by session_id order by min(created_at) desc limit 40
      ) t
    )
  ) into result;
  return result;
end;
$$;

-- Days that have data, newest first (for the day picker)
create or replace function public.analytics_days(p_platform text, p_env text)
returns table (day date)
language sql stable security definer set search_path = public as $$
  select distinct e.day from analytics_events e
  where public.is_admin() and e.platform = p_platform and e.env = p_env
  order by e.day desc limit 120;
$$;
