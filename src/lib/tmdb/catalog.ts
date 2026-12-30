import "server-only";
import type { RatingValue, Series, SeriesLiveInfo, SeriesSummary, UpcomingRelease } from "@/lib/types";
import { DEMO_CATALOG } from "./demo-catalog";
import * as tmdb from "./client";
import type { CatalogSource, SeasonDetails } from "./types";
import { fetchImdbLive } from "@/lib/ratings/providers/imdb";
import { getStoredProviderRatingsMany } from "@/lib/ratings/store";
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

/** Candidates rated (IMDb lookups) after ranking; the rest are never shown. */
const MAX_CANDIDATES = 90;
const MAX_RESULTS = 18;
export const MIN_IMDB_RATING = 8;
export const MIN_SEED_RATING = 8;

/**
 * Attach real IMDb ratings. Stored dataset rows for every item come from one
 * batched Supabase query; only the items without one look up their IMDb id
 * and OMDb (both cached), six at a time.
 */
async function withImdbRatings(items: SeriesSummary[]): Promise<SeriesSummary[]> {
  const stored = await getStoredProviderRatingsMany(
    items.map((i) => i.tmdbId),
    "imdb",
  ).catch(() => new Map<number, RatingValue[]>());
  const userRating = (values: RatingValue[] | undefined) => values?.find((v) => v.scoreType === "user_rating")?.score ?? null;
  const out: SeriesSummary[] = items.map((item) => ({ ...item, imdbRating: userRating(stored.get(item.tmdbId)) }));
  const missing = out.flatMap((item, i) => (item.imdbRating === null ? [i] : []));
  let next = 0;
  const worker = async () => {
    for (let k = next++; k < missing.length; k = next++) {
      const i = missing[k];
      try {
        const imdbId = await tmdb.tmdbImdbId(out[i].tmdbId);
        if (imdbId) out[i] = { ...out[i], imdbRating: userRating((await fetchImdbLive(imdbId)).values) };
      } catch {
        /* stays null: no rating rather than a guess */
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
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
   * Recommendations seeded from your completed and caught-up series (the
   * client sends those, most recently active first). Every one of them with
   * an IMDb rating of at least MIN_SEED_RATING is a seed, best-rated first.
   * Each seed's first page of TMDB recommendations is merged: a series
   * recommended by more seeds ranks higher, then by its average position in
   * those lists. Everything already in the library is removed, and only
   * titles with an IMDb rating of at least MIN_IMDB_RATING are kept. Without
   * qualifying seeds, this week's trending series go through the same filter.
   */
  async recommendations(libraryIds: number[], exclude: Set<number>): Promise<Sourced<SeriesSummary[]> & { seeded: boolean }> {
    if (tmdb.isTmdbConfigured()) {
      const ratedLibrary = await withImdbRatings(libraryIds.map((tmdbId) => ({ tmdbId }) as SeriesSummary));
      const seedIds = ratedLibrary
        .filter((s) => (s.imdbRating ?? 0) >= MIN_SEED_RATING)
        // Stable sort: equal ratings keep the client's most-recent-first order.
        .sort((a, b) => (b.imdbRating ?? 0) - (a.imdbRating ?? 0))
        .map((s) => s.tmdbId);

      let candidates: SeriesSummary[];
      if (seedIds.length === 0) {
        candidates = (await tmdb.tmdbTrending()).filter((s) => !exclude.has(s.tmdbId) && s.posterPath);
      } else {
        const lists = await Promise.allSettled(seedIds.map((id) => tmdb.tmdbRecommendations(id)));
        const tally = new Map<number, { item: SeriesSummary; seeds: number[]; positions: number }>();
        lists.forEach((l, i) => {
          if (l.status !== "fulfilled") return;
          l.value.forEach((item, position) => {
            if (exclude.has(item.tmdbId) || !item.posterPath) return;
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
      const rated = await withImdbRatings(candidates.slice(0, MAX_CANDIDATES));
      return {
        source: "tmdb",
        seeded: seedIds.length > 0,
        data: rated.filter((s) => (s.imdbRating ?? 0) >= MIN_IMDB_RATING).slice(0, MAX_RESULTS),
      };
    }
    const seedIds = libraryIds;
    // Demo: recommend unowned titles sharing genres with the seeds.
    const seedGenres = new Set(DEMO_CATALOG.filter((s) => seedIds.includes(s.tmdbId)).flatMap((s) => s.genres));
    const data = DEMO_CATALOG.filter((s) => !exclude.has(s.tmdbId))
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
