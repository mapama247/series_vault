-- Private calendar feed: a random code per user that makes up the secret part
-- of their /api/calendar/<code>.ics link. Google Calendar fetches that link
-- without signing in, so the code itself is the key. Null = no link yet.
alter table public.profiles add column if not exists calendar_token text unique
  check (calendar_token is null or calendar_token ~ '^[0-9a-f]{40}$');
