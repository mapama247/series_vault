import "server-only";
import { unstable_cache } from "next/cache";
import type { RatingValue, Series, SeriesLiveInfo, SeriesSummary, UpcomingRelease } from "@/lib/types";
import { DEMO_CATALOG } from "./demo-catalog";
import * as tmdb from "./client";
import type { CatalogSource, SeasonDetails } from "./types";
import { fetchImdbLive } from "@/lib/ratings/providers/imdb";
import { getDatasetRatings, getStoredProviderRatingsMany } from "@/lib/ratings/store";
import { distinctPlatforms } from "@/lib/platforms";

/**
 * Catalogue facade: TMDB when credentials are configured, otherwise the
 * bundled demo catalogue. Every response states its source so the UI can be
 * honest about where data came from.
 */
export interface Sourced<T> {
  source: CatalogSource;
  data: T;
}

const toSummary = (s: Series): SeriesSummary => ({
  tmdbId: s.tmdbId,
  title: s.title,
  originalTitle: s.originalTitle !== s.title ? s.originalTitle : null,
  overview: s.overview,
  posterPath: s.posterPath,
  backdropPath: s.backdropPath,
  firstAirDate: s.firstAirDate,
  genres: s.genres,
});

/** Candidates rated (IMDb lookups) after ranking. More than are shown, since your library is filtered out afterwards. */
const MAX_CANDIDATES = 150;
/** Returned per request: enough for the 20-card grid after the browser filters a stored copy. */
const MAX_RESULTS = 40;
export const MIN_IMDB_RATING = 8;
export const MIN_SEED_RATING = 8;

/**
 * Attach real IMDb ratings, never from OMDb (so no daily request limit):
 *  1. stored `ratings` rows for library series, in one batched query;
 *  2. for the rest, their IMDb id (TMDB, cached 30 days) looked up in the
 *     `imdb_ratings` dataset table (titles with 1,000+ votes), also batched.
 * Anything else stays unrated.
 */
async function withImdbRatings(items: SeriesSummary[]): Promise<SeriesSummary[]> {
  const stored = await getStoredProviderRatingsMany(
    items.map((i) => i.tmdbId),
    "imdb",
  ).catch(() => new Map<number, RatingValue[]>());
  const userRating = (values: RatingValue[] | undefined) => values?.find((v) => v.scoreType === "user_rating")?.score ?? null;
  const out: SeriesSummary[] = items.map((item) => ({ ...item, imdbRating: userRating(stored.get(item.tmdbId)) }));
  const missing = out.flatMap((item, i) => (item.imdbRating === null ? [i] : []));
  const imdbIds = new Map<number, string>();
  let next = 0;
  const worker = async () => {
    for (let k = next++; k < missing.length; k = next++) {
      const imdbId = await tmdb.tmdbImdbId(out[missing[k]].tmdbId).catch(() => null);
      if (imdbId) imdbIds.set(missing[k], imdbId);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const dataset = await getDatasetRatings([...imdbIds.values()]);
  for (const [i, imdbId] of imdbIds) {
    const r = dataset.get(imdbId);
    if (r) out[i] = { ...out[i], imdbRating: r.score };
  }
  return out;
}


/** Status, platforms and IMDb score for library series, six lookups at a time. */
async function liveInfo(ids: number[], region: string): Promise<SeriesLiveInfo[]> {
  // Stored IMDb ratings for all of them in one query; OMDb only for the rest.
  const stored = await getStoredProviderRatingsMany(ids, "imdb").catch(() => new Map<number, RatingValue[]>());
  const out: SeriesLiveInfo[] = [];
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < ids.length; i = next++) {
      try {
        const s = await tmdb.tmdbDetails(ids[i], region);
        const values = stored.get(s.tmdbId) ?? (s.imdbId ? ((await fetchImdbLive(s.imdbId).catch(() => null))?.values ?? []) : []);
        out.push({
          tmdbId: s.tmdbId,
          tmdbStatus: s.tmdbStatus ?? null,
          inProduction: s.inProduction,
          nextEpisodeToAir: s.nextEpisodeToAir ?? null,
          lastEpisodeToAir: s.lastEpisodeToAir ?? null,
          seasons: s.seasons,
          totalSeasons: s.totalSeasons,
          totalEpisodes: s.totalEpisodes,
          providers: distinctPlatforms(s.watchProviders ?? []),
          providersLink: s.watchProvidersLink ?? null,
          imdbRating: values.find((v) => v.scoreType === "user_rating")?.score ?? null,
        });
      } catch {
        /* leave this series out; the client shows nothing rather than a guess */
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}

/**
 * Episodes from the first day of the current month on, so the month on screen
 * shows its earlier releases too: the season of the latest aired episode (when
 * it aired this month), the season holding the next one, and the season after
 * it when TMDB already lists it.
 */
async function releases(ids: number[], from = `${new Date().toISOString().slice(0, 7)}-01`): Promise<UpcomingRelease[]> {
  const out: UpcomingRelease[] = [];
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < ids.length; i = next++) {
      try {
        const s = await tmdb.tmdbDetails(ids[i]);
        const next = s.nextEpisodeToAir;
        const last = s.lastEpisodeToAir;
        const seasons = new Set<number>();
        if (last?.airDate && last.airDate >= from) seasons.add(last.season);
        if (next) {
          seasons.add(next.season);
          if (s.seasons.some((x) => x.season_number === next.season + 1)) seasons.add(next.season + 1);
        }
        for (const n of seasons) {
          const season = await tmdb.tmdbSeason(s.tmdbId, n);
          for (const e of season.episodes) {
            if (e.airDate && e.airDate >= from) out.push({ tmdbId: s.tmdbId, title: s.title, season: e.seasonNumber, episode: e.episodeNumber, name: e.name, airDate: e.airDate });
          }
        }
      } catch {
        /* skip this series rather than guess its schedule */
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out.sort((a, b) => a.airDate.localeCompare(b.airDate) || a.title.localeCompare(b.title) || a.episode - b.episode);
}

const normalise = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const DAY = 86_400;

/**
 * Seeds: the library series (completed and caught up, sorted by id so the
 * cache key is stable) rated IMDb MIN_SEED_RATING+, best-rated first.
 * Cached for a day; after that the old answer is served while a fresh one
 * is computed in the background.
 */
const selectSeeds = unstable_cache(
  async (libraryIds: number[]): Promise<number[]> => {
    const rated = await withImdbRatings(libraryIds.map((tmdbId) => ({ tmdbId }) as SeriesSummary));
    // No rating at all means the rating sources failed, not that nothing
    // qualifies: throwing keeps this answer out of the cache.
    if (libraryIds.length > 0 && rated.every((s) => s.imdbRating == null)) throw new Error("IMDb ratings unavailable for the library");
    return rated
      .filter((s) => (s.imdbRating ?? 0) >= MIN_SEED_RATING)
      .sort((a, b) => (b.imdbRating ?? 0) - (a.imdbRating ?? 0))
      .map((s) => s.tmdbId);
  },
  ["recommendation-seeds-v4"],
  { revalidate: DAY },
);

/**
 * Ranked, rated recommendations for a set of seeds, before the library is
 * filtered out. Each seed's first page of TMDB recommendations is merged: a
 * series recommended by more seeds ranks higher, then by its average position
 * in those lists. The top MAX_CANDIDATES are rated and those under
 * MIN_IMDB_RATING dropped. Cached for a day per seed set, served stale while
 * it refreshes. A run where too many lookups failed throws instead, so it is
 * never cached. No seeds: this week's trending series.
 */
const rankedFor = unstable_cache(
  async (seedIds: number[]): Promise<SeriesSummary[]> => {
    const seeds = new Set(seedIds);
    let candidates: SeriesSummary[];
    if (seedIds.length === 0) {
      candidates = (await tmdb.tmdbTrending()).filter((s) => s.posterPath);
    } else {
      const lists = await Promise.allSettled(seedIds.map((id) => tmdb.tmdbRecommendations(id)));
      // A partial answer would be cached for a day: retry next time instead.
      const failed = lists.filter((l) => l.status === "rejected").length;
      if (failed > seedIds.length / 4) throw new Error(`TMDB recommendations failed for ${failed} of ${seedIds.length} seeds`);
      const tally = new Map<number, { item: SeriesSummary; seeds: number[]; positions: number }>();
      lists.forEach((l, i) => {
        if (l.status !== "fulfilled") return;
        l.value.forEach((item, position) => {
          if (seeds.has(item.tmdbId) || !item.posterPath) return;
          const t = tally.get(item.tmdbId);
          if (t) {
            t.seeds.push(seedIds[i]);
            t.positions += position;
          } else tally.set(item.tmdbId, { item, seeds: [seedIds[i]], positions: position });
        });
      });
      candidates = [...tally.values()]
        .sort((a, b) => b.seeds.length - a.seeds.length || a.positions / a.seeds.length - b.positions / b.seeds.length)
        .map((t) => ({ ...t.item, recommendedBy: t.seeds }));
    }
    const top = candidates.slice(0, MAX_CANDIDATES);
    const rated = await withImdbRatings(top);
    // Normally ~95% get a rating; far fewer means OMDb or Supabase failed.
    const ratedCount = rated.filter((s) => s.imdbRating != null).length;
    if (top.length > 0 && ratedCount < top.length / 2) throw new Error(`Only ${ratedCount} of ${top.length} candidates could be rated`);
    const kept = rated.filter((s) => (s.imdbRating ?? 0) >= MIN_IMDB_RATING);
    // With seeds, an empty list has only ever meant a failed run: don't cache it.
    if (seedIds.length > 0 && kept.length === 0) throw new Error(`No recommendations for ${seedIds.length} seeds`);
    return kept;
  },
  ["recommendations-ranked-v4"],
  { revalidate: DAY },
);

export const catalog = {
  configured: tmdb.isTmdbConfigured,

  async search(query: string, page = 1): Promise<Sourced<{ results: SeriesSummary[]; totalPages: number; totalResults: number }>> {
    if (tmdb.isTmdbConfigured()) return { source: "tmdb", data: await tmdb.tmdbSearch(query, page) };
    const q = normalise(query.trim());
    const results = DEMO_CATALOG.filter(
      (s) => normalise(s.title).includes(q) || normalise(s.originalTitle ?? "").includes(q) || s.genres.some((g) => normalise(g).includes(q)),
    ).map(toSummary);
    return { source: "demo", data: { results, totalPages: 1, totalResults: results.length } };
  },

  async trending(): Promise<Sourced<SeriesSummary[]>> {
    if (tmdb.isTmdbConfigured()) return { source: "tmdb", data: await tmdb.tmdbTrending() };
    return { source: "demo", data: DEMO_CATALOG.map(toSummary) };
  },

  async topRated(): Promise<Sourced<SeriesSummary[]>> {
    if (tmdb.isTmdbConfigured()) return { source: "tmdb", data: await tmdb.tmdbTopRated() };
    return { source: "demo", data: [...DEMO_CATALOG].reverse().map(toSummary) };
  },

  /**
   * Recommendations seeded from your completed and caught-up series. Every
   * one with an IMDb rating of at least MIN_SEED_RATING is a seed. The ranked
   * list depends only on the seeds and is cached for a day (see rankedFor);
   * `exclude` (your library) is applied afterwards, so adding a series hides
   * it at once without rebuilding anything. Without qualifying seeds, this
   * week's trending series go through the same IMDb filter.
   */
  async recommendations(libraryIds: number[], exclude: Set<number>): Promise<Sourced<SeriesSummary[]> & { seeded: boolean }> {
    if (tmdb.isTmdbConfigured()) {
      const seedIds = await selectSeeds([...new Set(libraryIds)].sort((a, b) => a - b));
      const ranked = await rankedFor(seedIds);
      return {
        source: "tmdb",
        seeded: seedIds.length > 0,
        data: ranked.filter((s) => !exclude.has(s.tmdbId)).slice(0, MAX_RESULTS),
      };
    }
    const seedIds = libraryIds;
    // Demo: recommend unowned titles sharing genres with the seeds.
    const seedGenres = new Set(DEMO_CATALOG.filter((s) => seedIds.includes(s.tmdbId)).flatMap((s) => s.genres));
    const data = DEMO_CATALOG.filter((s) => !exclude.has(s.tmdbId) && !seedIds.includes(s.tmdbId))
      .map((s) => ({ s, score: s.genres.filter((g) => seedGenres.has(g)).length }))
      .sort((a, b) => b.score - a.score)
      .map(({ s }) => toSummary(s));
    return { source: "demo", seeded: seedIds.length > 0, data };
  },

  /** Episodes airing on or after `from` (YYYY-MM-DD; default: the first of this month). */
  async releases(ids: number[], from?: string): Promise<Sourced<UpcomingRelease[]>> {
    // The demo catalogue has no schedules.
    return tmdb.isTmdbConfigured() ? { source: "tmdb", data: await releases(ids, from) } : { source: "demo", data: [] };
  },

  async liveInfo(ids: number[], region: string): Promise<Sourced<SeriesLiveInfo[]>> {
    if (tmdb.isTmdbConfigured()) return { source: "tmdb", data: await liveInfo(ids, region) };
    // Demo catalogue: status only; no live streaming or rating data.
    const data = DEMO_CATALOG.filter((s) => ids.includes(s.tmdbId)).map((s) => ({
      tmdbId: s.tmdbId,
      tmdbStatus: s.tmdbStatus ?? null,
      inProduction: s.inProduction,
      nextEpisodeToAir: null,
      providers: [],
      providersLink: null,
      imdbRating: null,
    }));
    return { source: "demo", data };
  },

  async details(tmdbId: number, region?: string): Promise<Sourced<Series> | null> {
    if (tmdb.isTmdbConfigured()) {
      try {
        return { source: "tmdb", data: await tmdb.tmdbDetails(tmdbId, region, { runtimes: true }) };
      } catch (e) {
        if (e instanceof tmdb.TmdbError && e.status === 404) return null;
        throw e;
      }
    }
    const s = DEMO_CATALOG.find((x) => x.tmdbId === tmdbId);
    return s ? { source: "demo", data: s } : null;
  },

  async season(tmdbId: number, season: number): Promise<Sourced<SeasonDetails> | null> {
    if (tmdb.isTmdbConfigured()) {
      try {
        return { source: "tmdb", data: await tmdb.tmdbSeason(tmdbId, season) };
      } catch (e) {
        if (e instanceof tmdb.TmdbError && e.status === 404) return null;
        throw e;
      }
    }
    const s = DEMO_CATALOG.find((x) => x.tmdbId === tmdbId);
    const info = s?.seasons.find((x) => x.season_number === season);
    if (!s || !info) return null;
    return {
      source: "demo",
      data: {
        seasonNumber: season,
        name: info.name,
        overview: "",
        episodes: Array.from({ length: info.episode_count }, (_, i) => ({
          episodeNumber: i + 1,
          seasonNumber: season,
          name: `Episode ${i + 1}`,
          overview: "",
          airDate: null,
          runtime: s.episodeRunTime,
          stillPath: null,
        })),
      },
    };
  },
};
