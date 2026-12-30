-- Notes, priority and the started/completed dates were removed from the app
-- (along with the Edit entry dialog that set them), so their columns go too.
-- Deploy the app version that no longer writes them before running this.

-- library_overview selects some of these columns, so it is rebuilt without them.
drop view if exists public.library_overview;

alter table public.user_series
  drop column if exists notes,
  drop column if exists priority,
  drop column if exists date_started,
  drop column if exists date_completed;

create view public.library_overview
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
  us.date_added,
  us.last_watched_at,
  s.tmdb_id,
  s.imdb_id,
  us.user_id,
  us.series_id
from public.user_series us
join public.series s on s.id = us.series_id;

revoke all on public.library_overview from anon;
grant select on public.library_overview to authenticated;
