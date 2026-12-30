-- SeriesVault initial schema
-- Shared catalogue (series, provider ratings) + per-user library data protected by RLS.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.series_status as enum ('planned', 'watching', 'completed', 'dropped');
create type public.rating_provider as enum ('imdb', 'rotten_tomatoes', 'filmaffinity', 'tmdb');

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username is null or char_length(username) between 2 and 40),
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Create a profile automatically for each new user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- series: shared catalogue cache keyed by TMDB id (no duplicates)
-- ---------------------------------------------------------------------------
create table public.series (
  id uuid primary key default gen_random_uuid(),
  tmdb_id integer not null unique,
  imdb_id text unique check (imdb_id is null or imdb_id ~ '^tt[0-9]+$'),
  tvdb_id integer,
  title text not null,
  original_title text,
  overview text,
  poster_path text,
  backdrop_path text,
  first_air_date date,
  last_air_date date,
  genres text[] not null default '{}',
  networks text[] not null default '{}',
  total_seasons integer not null default 0 check (total_seasons >= 0),
  total_episodes integer not null default 0 check (total_episodes >= 0),
  -- [{ "season_number": 1, "episode_count": 10, "name": "Season 1", "air_date": "2020-01-01" }]
  seasons jsonb not null default '[]'::jsonb,
  episode_run_time integer,
  in_production boolean,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_series: a user's library entry (one per user + series)
-- current_season / current_episode point at the NEXT episode to watch.
-- ---------------------------------------------------------------------------
create table public.user_series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  series_id uuid not null references public.series (id) on delete cascade,
  status public.series_status not null default 'planned',
  current_season integer not null default 1 check (current_season >= 0),
  current_episode integer not null default 1 check (current_episode >= 0),
  personal_rating numeric(3, 1) check (personal_rating is null or personal_rating between 0 and 10),
  personal_review text,
  notes text,
  priority smallint not null default 0 check (priority between 0 and 3),
  date_added timestamptz not null default now(),
  date_started timestamptz,
  date_completed timestamptz,
  last_watched_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, series_id)
);

create index user_series_user_status_idx on public.user_series (user_id, status);

-- ---------------------------------------------------------------------------
-- ratings: external ratings with provenance.
-- entered_by is null for provider-fetched rows (written server-side with the
-- service role) and set to the user id for manually entered ratings.
-- ---------------------------------------------------------------------------
create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.series (id) on delete cascade,
  provider public.rating_provider not null,
  score numeric(5, 2) not null check (score >= 0),
  -- e.g. 'user_rating' (IMDb), 'tomatometer', 'audience_score', 'community_rating'
  score_type text not null,
  -- scale of the score: 10 or 100
  scale smallint not null default 10 check (scale in (5, 10, 100)),
  vote_count integer check (vote_count is null or vote_count >= 0),
  source text not null,
  source_url text,
  entered_by uuid references auth.users (id) on delete cascade,
  last_updated timestamptz not null default now()
);

create unique index ratings_unique_idx
  on public.ratings (series_id, provider, score_type, entered_by) nulls not distinct;

-- ---------------------------------------------------------------------------
-- watched_episodes: viewing history (no duplicates)
-- ---------------------------------------------------------------------------
create table public.watched_episodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  series_id uuid not null references public.series (id) on delete cascade,
  season_number integer not null check (season_number >= 0),
  episode_number integer not null check (episode_number >= 1),
  watched_at timestamptz not null default now(),
  unique (user_id, series_id, season_number, episode_number)
);

create index watched_episodes_user_series_idx on public.watched_episodes (user_id, series_id);
create index watched_episodes_user_watched_at_idx on public.watched_episodes (user_id, watched_at);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger series_touch before update on public.series
  for each row execute function public.touch_updated_at();
create trigger user_series_touch before update on public.user_series
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.series enable row level security;
alter table public.user_series enable row level security;
alter table public.ratings enable row level security;
alter table public.watched_episodes enable row level security;

-- profiles: own row only
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

-- series: shared catalogue. Any signed-in user may read it and cache TMDB
-- metadata into it; rows are never deleted by clients.
create policy "series_select_authenticated" on public.series
  for select to authenticated using (true);
create policy "series_insert_authenticated" on public.series
  for insert to authenticated with check (true);
create policy "series_update_authenticated" on public.series
  for update to authenticated using (true) with check (true);

-- user_series: own rows only
create policy "user_series_all_own" on public.user_series
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- watched_episodes: own rows only
create policy "watched_episodes_all_own" on public.watched_episodes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ratings: provider rows are readable by everyone signed in; manual rows only
-- by their author. Clients may only write manual rows they own. Provider rows
-- are written by the server with the service role (bypasses RLS).
create policy "ratings_select" on public.ratings
  for select to authenticated
  using (entered_by is null or entered_by = (select auth.uid()));
create policy "ratings_insert_manual" on public.ratings
  for insert to authenticated with check (entered_by = (select auth.uid()));
create policy "ratings_update_manual" on public.ratings
  for update to authenticated
  using (entered_by = (select auth.uid())) with check (entered_by = (select auth.uid()));
create policy "ratings_delete_manual" on public.ratings
  for delete to authenticated using (entered_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Table privileges for the Data API. Explicit so the schema works even when
-- the project was created without "Grant API access to new tables
-- automatically". RLS above still decides which rows each user can touch.
-- anon gets nothing: every client feature requires sign-in.
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.series to authenticated;
grant select, insert, update, delete on public.user_series to authenticated;
grant select, insert, update, delete on public.watched_episodes to authenticated;
grant select, insert, update, delete on public.ratings to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
