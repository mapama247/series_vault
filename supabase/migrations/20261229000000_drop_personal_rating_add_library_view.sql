-- ---------------------------------------------------------------------------
-- 1. Personal rating and review were removed from the app.
-- ---------------------------------------------------------------------------
alter table public.user_series
  drop column if exists personal_rating,
  drop column if exists personal_review;

-- ---------------------------------------------------------------------------
-- 2. A readable view of each library for the Supabase Table Editor.
--    user_series stores ids (user_id, series_id) that point at auth.users and
--    series; this joins in the series title and the number of episodes watched.
--    security_invoker makes the view obey the callers' RLS, so through the
--    Data API a signed-in user still only sees their own rows.
-- ---------------------------------------------------------------------------
create or replace view public.library_overview
with (security_invoker = true) as
select
  s.title,
  us.status,
  us.current_season,
  us.current_episode,
  (
    select count(*)
    from public.watched_episodes we
    where we.user_id = us.user_id and we.series_id = us.series_id
  ) as episodes_watched,
  s.total_episodes,
  us.priority,
  us.notes,
  us.date_added,
  us.date_completed,
  s.tmdb_id,
  s.imdb_id,
  us.user_id,
  us.series_id
from public.user_series us
join public.series s on s.id = us.series_id;

revoke all on public.library_overview from anon;
grant select on public.library_overview to authenticated;
