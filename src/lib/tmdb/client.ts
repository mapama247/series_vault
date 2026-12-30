import "server-only";
import type { Series, SeriesSummary } from "@/lib/types";
import type { SeasonDetails, TmdbPaged, TmdbSeason, TmdbTvDetails, TmdbTvListItem } from "./types";

const API_BASE = "https://api.themoviedb.org/3";

export class TmdbError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export function isTmdbConfigured(): boolean {
  return Boolean(process.env.TMDB_API_READ_ACCESS_TOKEN || process.env.TMDB_API_KEY);
}

/** Server-side TMDB request. Credentials never leave the server. */
async function tmdbFetch<T>(path: string, params: Record<string, string> = {}, revalidate = 3600): Promise<T> {
  const url = new URL(API_BASE + path);
  const token = process.env.TMDB_API_READ_ACCESS_TOKEN;
  const key = process.env.TMDB_API_KEY;
  if (!token && key) url.searchParams.set("api_key", key);
  url.searchParams.set("language", process.env.TMDB_LANGUAGE || "en-US");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, {
    headers: { accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    next: { revalidate },
  });
  if (!res.ok) throw new TmdbError(`TMDB ${res.status} for ${path}`, res.status);
  return (await res.json()) as T;
}

let genreCache: { at: number; map: Map<number, string> } | null = null;
async function genreMap(): Promise<Map<number, string>> {
  if (genreCache && Date.now() - genreCache.at < 86_400_000) return genreCache.map;
  const data = await tmdbFetch<{ genres: { id: number; name: string }[] }>("/genre/tv/list", {}, 86_400 * 7);
  genreCache = { at: Date.now(), map: new Map(data.genres.map((g) => [g.id, g.name])) };
  return genreCache.map;
}

async function mapList(items: TmdbTvListItem[]): Promise<SeriesSummary[]> {
  const genres = await genreMap().catch(() => new Map<number, string>());
  return items.map((i) => ({
    tmdbId: i.id,
    title: i.name,
    originalTitle: i.original_name !== i.name ? i.original_name : null,
    overview: i.overview,
    posterPath: i.poster_path,
    backdropPath: i.backdrop_path,
    firstAirDate: i.first_air_date || null,
    genres: i.genre_ids.map((id) => genres.get(id)).filter((g): g is string => !!g),
    voteAverage: i.vote_average,
  }));
}

export async function tmdbSearch(query: string, page = 1) {
  const data = await tmdbFetch<TmdbPaged<TmdbTvListItem>>(
    "/search/tv",
    { query, page: String(page), include_adult: "false" },
    600,
  );
  return { results: await mapList(data.results), totalPages: data.total_pages, totalResults: data.total_results };
}

export async function tmdbTrending() {
  const data = await tmdbFetch<TmdbPaged<TmdbTvListItem>>("/trending/tv/week", {}, 3600 * 6);
  return mapList(data.results);
}

export async function tmdbTopRated() {
  const data = await tmdbFetch<TmdbPaged<TmdbTvListItem>>("/tv/top_rated", {}, 3600 * 24);
  return mapList(data.results);
}

export async function tmdbRecommendations(tmdbId: number) {
  // These lists drift slowly; a week is plenty (served stale while refreshing).
  const data = await tmdbFetch<TmdbPaged<TmdbTvListItem>>(`/tv/${tmdbId}/recommendations`, {}, 3600 * 24 * 7);
  return mapList(data.results);
}

/** IMDb id for a series (changes almost never: cached for 30 days). */
export async function tmdbImdbId(tmdbId: number): Promise<string | null> {
  const d = await tmdbFetch<{ imdb_id?: string | null }>(`/tv/${tmdbId}/external_ids`, {}, 3600 * 24 * 30);
  return d.imdb_id || null;
}

/** Middle value, so one long finale or short special can't skew the typical length. */
const median = (xs: number[]) => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return Math.round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
};

/**
 * Every episode's runtime, by season number. TMDB returns up to 20 appended
 * seasons per request, so long series take a few requests.
 */
async function episodeRuntimes(tmdbId: number, seasonNumbers: number[]): Promise<Map<number, (number | null)[]>> {
  const out = new Map<number, (number | null)[]>();
  for (let i = 0; i < seasonNumbers.length; i += 20) {
    const chunk = seasonNumbers.slice(i, i + 20);
    const d = await tmdbFetch<Record<string, TmdbSeason | undefined>>(`/tv/${tmdbId}`, { append_to_response: chunk.map((n) => `season/${n}`).join(",") }, 3600 * 6);
    for (const n of chunk) {
      const season = d[`season/${n}`];
      if (!season) continue;
      const list: (number | null)[] = [];
      for (const e of season.episodes) if (e.episode_number > 0) list[e.episode_number - 1] = e.runtime && e.runtime > 0 ? e.runtime : null;
      out.set(n, Array.from(list, (x) => x ?? null));
    }
  }
  return out;
}

/** Full details. With `runtimes`, every episode's length is fetched too (for stored library series). */
export async function tmdbDetails(tmdbId: number, region = "US", { runtimes = false }: { runtimes?: boolean } = {}): Promise<Series> {
  const d = await tmdbFetch<TmdbTvDetails>(`/tv/${tmdbId}`, { append_to_response: "external_ids,watch/providers" }, 3600 * 6);
  const providers = d["watch/providers"]?.results?.[region.toUpperCase()];
  const byEpisode = runtimes
    ? await episodeRuntimes(
        tmdbId,
        d.seasons.filter((s) => s.season_number > 0 && s.episode_count > 0).map((s) => s.season_number),
      ).catch(() => new Map<number, (number | null)[]>())
    : new Map<number, (number | null)[]>();
  const known = [...byEpisode.values()].flat().filter((x): x is number => x !== null);
  const runtime = median(known) ?? d.episode_run_time?.[0] ?? d.last_episode_to_air?.runtime ?? null;
  return {
    tmdbId: d.id,
    imdbId: d.external_ids?.imdb_id || null,
    tvdbId: d.external_ids?.tvdb_id || null,
    title: d.name,
    originalTitle: d.original_name || null,
    overview: d.overview,
    tagline: d.tagline || null,
    posterPath: d.poster_path,
    backdropPath: d.backdrop_path,
    firstAirDate: d.first_air_date || null,
    lastAirDate: d.last_air_date || null,
    genres: d.genres.map((g) => g.name),
    networks: d.networks.map((n) => n.name),
    totalSeasons: d.number_of_seasons,
    totalEpisodes: d.number_of_episodes,
    seasons: d.seasons.map((s) => ({
      season_number: s.season_number,
      episode_count: s.episode_count,
      name: s.name,
      air_date: s.air_date,
      poster_path: s.poster_path,
      ...(byEpisode.has(s.season_number) ? { runtimes: byEpisode.get(s.season_number) } : {}),
    })),
    episodeRunTime: runtime,
    inProduction: d.in_production,
    tmdbStatus: d.status,
    originCountry: d.origin_country,
    createdBy: d.created_by.map((c) => c.name),
    watchProviders: (providers?.flatrate ?? []).map((p) => ({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path })),
    watchProvidersLink: providers?.link ?? null,
    lastEpisodeToAir: d.last_episode_to_air ? { season: d.last_episode_to_air.season_number, episode: d.last_episode_to_air.episode_number, airDate: d.last_episode_to_air.air_date ?? null } : null,
    nextEpisodeToAir: d.next_episode_to_air
      ? { season: d.next_episode_to_air.season_number, episode: d.next_episode_to_air.episode_number, airDate: d.next_episode_to_air.air_date || null }
      : null,
  };
}

export async function tmdbSeason(tmdbId: number, season: number): Promise<SeasonDetails> {
  const s = await tmdbFetch<TmdbSeason>(`/tv/${tmdbId}/season/${season}`, {}, 3600 * 6);
  return {
    seasonNumber: s.season_number,
    name: s.name,
    overview: s.overview,
    episodes: s.episodes.map((e) => ({
      episodeNumber: e.episode_number,
      seasonNumber: e.season_number,
      name: e.name,
      overview: e.overview,
      airDate: e.air_date,
      runtime: e.runtime,
      stillPath: e.still_path,
    })),
  };
}
