-- Give a friend or tester free Pro (no App Store / Google Play purchase, nothing billed).
-- Works in the iPhone app, the Android app and on the website, as long as they are signed in.
--
-- 1. Your friend installs the app and signs up (or signs in) with their email.
--    If they used "Continue with Apple" and hid their email, use the address shown on their Account
--    screen (it ends in @privaterelay.appleid.com).
-- 2. Put their emails in the list below (keep the quotes) and set how long Pro lasts.
-- 3. Paste into Supabase → SQL Editor and Run. They get Pro the next time they open the app.

with friends(email) as (
  values
    ('friend1@example.com'),
    ('friend2@example.com')
)
insert into public.entitlements (user_id, plan, status, expires_at, source, updated_at)
select u.id, 'lifetime', 'active', now() + interval '3 months', 'gift', now()
from auth.users u
join friends f on u.email = lower(f.email)
on conflict (user_id) do update
  set plan = 'lifetime', status = 'active', expires_at = excluded.expires_at, source = 'gift', updated_at = now()
  -- never replace a plan someone paid for, or an admin's
  where entitlements.source = 'gift' or entitlements.plan = 'free' or entitlements.status <> 'active'
    or entitlements.expires_at < now();
-- For Pro with no end date, change  now() + interval '3 months'  to  null.

-- Check who has a gift (an email missing from this list hasn't signed up yet):
select u.email, e.plan, e.expires_at, e.source
from public.entitlements e
join auth.users u on u.id = e.user_id
where e.source = 'gift'
order by u.email;

-- To take a gift back early, run this with their email:
-- update public.entitlements set status = 'revoked', updated_at = now()
-- where source = 'gift' and user_id = (select id from auth.users where email = lower('friend1@example.com'));
