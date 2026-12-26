-- Country (2-letter code) on analytics events, for the dashboard's "Top countries".
-- The app looks it up from sonobuddy.com (Vercel's edge); no IP or city is stored.
-- Run once in Supabase → SQL Editor. Safe to run again.

alter table public.analytics_events
  add column if not exists country text check (country is null or country ~ '^[A-Z]{2}$');

-- Sessions, paywall views and purchases per country, all time.
create or replace function public.analytics_countries(p_platform text, p_env text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'country', country, 'sessions', sessions, 'paywall', paywall, 'purchases', purchases
    ) order by sessions desc), '[]'::jsonb)
    from (
      select country,
        count(distinct session_id) as sessions,
        count(*) filter (where kind = 'event' and name = 'paywall_view') as paywall,
        count(*) filter (where kind = 'event' and name = 'paywall_purchase') as purchases
      from analytics_events
      where platform = p_platform and env = p_env and country is not null
      group by country
    ) t
  );
end $$;

revoke execute on function public.analytics_countries(text, text) from public, anon;
grant  execute on function public.analytics_countries(text, text) to authenticated;

notify pgrst, 'reload schema';
