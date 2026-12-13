-- Heatmap by member type: each event records whether it came from a free or a Pro member, so the
-- heatmap can show free and Pro taps separately (each on the matching version of the screen).
-- Empty (null) for events recorded before this, and for admin/test accounts. Run once in Supabase → SQL Editor.

alter table public.analytics_events add column if not exists pro boolean;
create index if not exists analytics_events_heat_idx on public.analytics_events (platform, env, day, screen, kind, pro);
