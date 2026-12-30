-- IMDb ratings for every title with at least 1,000 votes, from IMDb's
-- non-commercial datasets (personal, non-commercial use only). Filled by the
-- daily cron /api/cron/imdb-ratings (or `npm run ratings:imdb-sync`). Keyed by
-- IMDb id, so recommendation candidates that are not in anyone's library can
-- be rated without OMDb. Server-only: RLS on and no policies, so only the
-- service role reads or writes it.
create table if not exists public.imdb_ratings (
  imdb_id text primary key check (imdb_id ~ '^tt[0-9]+$'),
  rating numeric(3, 1) not null check (rating between 0 and 10),
  votes integer not null check (votes >= 0),
  updated_at timestamptz not null default now()
);

alter table public.imdb_ratings enable row level security;
grant all on public.imdb_ratings to service_role;
