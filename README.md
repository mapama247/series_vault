# SeriesVault

A personal TV series tracker with a dark, cinematic interface. Search the TMDB catalogue, keep a Pending list, track every episode, and see each series' IMDb score.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · shadcn/ui-style components (Radix) · Supabase (Postgres + Auth) · TMDB API · installable PWA.

## Quick start

```bash
npm install
cp .env.example .env.local   # optional: every credential is optional
npm run dev                  # http://localhost:3000
```

With no credentials the app runs fully in **local + demo mode**:

| Missing credential | Fallback |
|---|---|
| TMDB | A bundled catalogue of 20 finished series with their real TMDB/IMDb IDs and season/episode counts. There are no posters; a typographic title card is shown instead. Once a key is set, library entries pick up live metadata and posters on their own. |
| Supabase | Library, history and manual ratings are stored in `localStorage`. No sign-in. |
| OMDb / ratings | External ratings show **"Not available"**. You can enter missing scores by hand. |

Requires Node ≥ 18.18 (Node 22 is recommended; Supabase prints a deprecation warning on 18/20).

## Environment variables

See [.env.example](.env.example). Server-only secrets are never sent to the browser. All third-party calls go through `src/app/api/*`.

| Variable | Scope | Purpose |
|---|---|---|
| `TMDB_API_READ_ACCESS_TOKEN` *(or `TMDB_API_KEY`)* | server | Catalogue, search, seasons, posters, watch providers |
| `TMDB_LANGUAGE`, `DEFAULT_REGION` | server | Metadata language, default streaming region |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Auth and cloud library (protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | server | Caches provider ratings; used by the IMDb dataset sync |
| `OMDB_API_KEY` | server | IMDb rating and votes |

## Database (Supabase)

Run the migrations in order:

1. [20261228000000_initial_schema.sql](supabase/migrations/20261228000000_initial_schema.sql): the schema, RLS and grants.
2. [20261229000000_drop_personal_rating_add_library_view.sql](supabase/migrations/20261229000000_drop_personal_rating_add_library_view.sql): drops the retired personal rating and review columns, and adds the `library_overview` view.
3. [20261230000000_add_caught_up_status.sql](supabase/migrations/20261230000000_add_caught_up_status.sql): adds the `caught_up` status.
4. [20261231000000_drop_notes_priority_dates.sql](supabase/migrations/20261231000000_drop_notes_priority_dates.sql): drops the retired notes, priority, started and completed date columns, and rebuilds `library_overview` without them.
5. [20261231100000_add_calendar_token.sql](supabase/migrations/20261231100000_add_calendar_token.sql): adds the private calendar feed code to `profiles`.
6. [20261231200000_add_imdb_ratings.sql](supabase/migrations/20261231200000_add_imdb_ratings.sql): adds `imdb_ratings`, IMDb's rating for every title with 1,000+ votes, used to rate recommendations.

```bash
# hosted project
supabase link --project-ref <ref>
supabase db push
# or paste the SQL into the dashboard SQL editor
```

It creates the following:

- **`profiles`**: created automatically for each new auth user (trigger).
- **`series`**: a shared catalogue cache. `tmdb_id` is unique, and so is `imdb_id`, so the same series can't be stored twice. It also stores `seasons` (jsonb), which progress tracking needs.
- **`user_series`**: one row per user and series (`unique(user_id, series_id)`). Holds status, the pointer to the next episode, and when it was added and last watched. It references `series` by id, so titles live in `series`.
- **`library_overview`** (view): `user_series` joined with the series title and the number of episodes watched, for reading your library in the Table Editor. It follows RLS (`security_invoker`).
- **`watched_episodes`**: `unique(user_id, series_id, season_number, episode_number)`, so an episode can't be recorded twice.
- **`ratings`**: each rating stores its provider, score type, scale, vote count, `source`, `source_url` and `last_updated`. `entered_by` is null for rows fetched from a provider and holds the user id for manual entries.
- **RLS**: users can only read and write their own `user_series`, `watched_episodes`, `profiles` and manual ratings. Provider ratings are written only by the server with the service role.

In Supabase Auth, set the Site URL and add `<origin>/auth/callback` as a redirect URL.

### Google sign-in (optional)

The "Continue with Google" button appears on the sign-in page only once the Google provider is enabled in Supabase. No app environment variables are involved, because the Google client secret lives in Supabase.

1. In Google Cloud Console, create a project, configure the OAuth consent screen ("External"; add yourself as a test user while it's in testing), then create an **OAuth client ID** of type *Web application*.
   - Authorized JavaScript origins: `http://localhost:3123` (plus your production URL).
   - Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback` (shown in Supabase on the Google provider page).
2. In Supabase, open **Authentication → Sign In / Providers → Google**, enable it, and paste the Client ID and Client secret.
3. Make sure `<origin>/auth/callback` is in Supabase's Redirect URLs, as above.

## Ratings: what is real and what isn't

Ratings are never invented. Every rating is matched by **IMDb ID**, never by title. A provider either returns a real value with its source and retrieval time, or nothing at all.

| Provider | Access route implemented | Notes |
|---|---|---|
| IMDb | 1) IMDb's official **non-commercial datasets**, loaded daily by the Vercel cron `/api/cron/imdb-ratings` (or by hand with `npm run ratings:imdb-sync`): your library's series, plus every title with 1,000+ votes in `imdb_ratings` for recommendations. 2) **OMDb API** (licensed key), only for library series the datasets don't cover; recommendations never use it. | The datasets are for personal, non-commercial use only. Stored rows are used however old they are. |

Rotten Tomatoes and FilmAffinity are not included: neither has a public API, OMDb rarely carries Rotten Tomatoes scores for TV, and scraping either site is not permitted.

To add a provider, create `src/lib/ratings/providers/<name>.ts` that implements `RatingProvider`, then register it in `src/lib/ratings/registry.ts`.

## Architecture

```
src/
  app/                 routes (home, library, pending, watching, completed, search,
                       series/[id], stats, settings, login) + api/ (tmdb, ratings, status)
  components/
    ui/                shadcn-style primitives (button, dialog, select, tabs, …)
    layout/            sidebar, mobile bottom nav, top bar, quick-add dialog
    series/ detail/ library/ stats/ settings/ home/ search/
    providers/         LibraryProvider (state + persistence), PreferencesProvider
  lib/
    library/           progress.ts (pure episode logic), stats.ts, csv.ts,
                       repository.ts + local-repository.ts + supabase-repository.ts
    tmdb/              server client, catalogue facade (TMDB ↔ demo), demo catalogue
    ratings/           provider interface, providers/, registry, Supabase cache
    supabase/          browser / server / admin clients, config
  middleware.ts        refreshes the Supabase session; requires sign-in when Supabase is configured
supabase/migrations/   SQL schema + RLS
scripts/               IMDb dataset sync
```

- **Persistence.** `LibraryProvider` applies every change optimistically, then sends it to a `LibraryRepository`. `LocalRepository` writes a snapshot to `localStorage`; `SupabaseRepository` sends the matching row-level writes. Writes run one at a time, and a write that fails is rolled back with a toast.
- **Episode tracking** (`lib/library/progress.ts`). The `watched_episodes` set is the source of truth, and the pointer and status are derived from it. "Mark episode as watched" records the next unwatched episode and moves on, crossing into the next season when needed. When every available episode is watched, the series is marked **Completed**. Marking an episode on a Planned series moves it to **Watching**. "Set progress" corrects the history by hand.
- **Images.** A custom `next/image` loader requests TMDB's own pre-sized images (`w154` to `w780`), so there's no extra optimisation cost.
- **Caching.** TMDB responses are cached with `fetch` revalidation (search 10 min, details 6 h, genres 7 d) plus CDN `s-maxage` headers. OMDb responses are cached for 24 h.
- **PWA.** `app/manifest.ts`, PNG and maskable icons, an Apple touch icon, and `public/sw.js`. The service worker caches assets and TMDB images first, loads pages from the network first with an offline fallback, and never caches `/api`. It is registered in production builds only.

## Scripts

| Command | |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` / `lint` | TypeScript / ESLint |
| `npm run ratings:imdb-sync` | Import IMDb ratings for every catalogued series from the official datasets |

## Deploying to Vercel

1. Import the repository and add the environment variables above (mark the secrets as server-only).
2. Run the Supabase migrations and set the auth redirect URL to `https://<domain>/auth/callback`.
3. The Vercel cron in `vercel.json` imports IMDb ratings daily at 09:30 UTC; it needs `SUPABASE_SERVICE_ROLE_KEY` (and `CRON_SECRET`) set in Vercel.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability comes from JustWatch via TMDB. IMDb data comes from IMDb's non-commercial datasets or OMDb, for personal use.
