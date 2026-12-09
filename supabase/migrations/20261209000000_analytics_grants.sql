-- Fix: no sessions on /admin/heatmap. The app adds analytics rows as an anonymous visitor, which needs
-- table permissions as well as the row policies. Newer Supabase projects don't grant these automatically
-- for tables made in the SQL Editor, so every upload was refused while the dashboard (which reads through
-- admin-only functions) still loaded and showed 0. Run once in Supabase → SQL Editor. Safe to run again.

grant usage on schema public to anon, authenticated;
grant insert on public.analytics_events to anon, authenticated;
grant insert on public.purchases to anon, authenticated;
grant select, update on public.purchases to authenticated;
grant select, delete on public.analytics_events to authenticated;
grant usage, select on sequence public.analytics_events_id_seq to anon, authenticated;
grant usage, select on sequence public.purchases_id_seq to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- Check: rows per app and test/live. Run this a few minutes after opening the app or website.
select platform, env, count(*) as events, count(distinct session_id) as sessions, max(created_at) as latest
from public.analytics_events
group by platform, env
order by latest desc;
