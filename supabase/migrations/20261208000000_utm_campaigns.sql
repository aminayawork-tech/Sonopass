-- UTM campaign tracking for the website: utm_source / utm_medium / utm_campaign / utm_content are saved
-- on the first screen of each visit, and "store clicks" (sonopass.com/get sending someone to the App Store
-- or Google Play) are counted per campaign. Run once in Supabase → SQL Editor, after the earlier
-- analytics files (20261205… and 20261207…).

alter table public.analytics_events add column if not exists utm_source text;
alter table public.analytics_events add column if not exists utm_medium text;
alter table public.analytics_events add column if not exists utm_campaign text;
alter table public.analytics_events add column if not exists utm_content text;

create or replace function public.analytics_campaigns(p_platform text, p_env text, p_days int default 30)
returns table (
  utm_source text, utm_medium text, utm_campaign text, utm_content text,
  visits bigint, store_clicks bigint, ios_clicks bigint, android_clicks bigint, paywall_views bigint
)
language sql stable security definer set search_path = public as $$
  with tagged as (
    -- one row per visit that arrived with UTM tags (tags are on the visit's first screen)
    select distinct on (e.session_id) e.session_id, e.utm_source, e.utm_medium, e.utm_campaign, e.utm_content
    from analytics_events e
    where public.is_admin() and e.platform = p_platform and e.env = p_env
      and e.day >= (now() at time zone 'utc')::date - (p_days - 1)
      and e.kind = 'view' and e.utm_source is not null
    order by e.session_id, e.created_at
  ),
  events as (
    select e.session_id, e.name, e.detail from analytics_events e
    where e.platform = p_platform and e.env = p_env and e.kind = 'event'
      and e.day >= (now() at time zone 'utc')::date - (p_days - 1)
      and e.session_id in (select session_id from tagged)
  )
  select t.utm_source, t.utm_medium, t.utm_campaign, t.utm_content,
         count(distinct t.session_id) as visits,
         count(ev.*) filter (where ev.name = 'store_redirect') as store_clicks,
         count(ev.*) filter (where ev.name = 'store_redirect' and ev.detail = 'ios') as ios_clicks,
         count(ev.*) filter (where ev.name = 'store_redirect' and ev.detail = 'android') as android_clicks,
         count(ev.*) filter (where ev.name = 'paywall_view') as paywall_views
  from tagged t
  left join events ev on ev.session_id = t.session_id
  group by 1, 2, 3, 4
  order by visits desc, store_clicks desc
  limit 100;
$$;
