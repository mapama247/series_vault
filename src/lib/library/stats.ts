import type { LibraryEntry, Series, WatchedMap } from "@/lib/types";
import { regularSeasons, watchedCount } from "./progress";

const DEFAULT_RUNTIME_MIN = 45;

export interface LibraryStats {
  seriesWatched: number;
  seriesCompleted: number;
  episodesWatched: number;
  hoursWatched: number;
  /** Total watch time in whole minutes: the sum of each watched episode's runtime. */
  minutesWatched: number;
  hoursEstimatedFromDefault: boolean;
  byStatus: { status: string; count: number }[];
  genres: { genre: string; count: number; episodes: number }[];
  /** Each watched series counted once, under its first TMDB genre, so shares add up to 100%. */
  mainGenres: { genre: string; series: number; episodes: number }[];
}

/**
 * Minutes for the watched episodes: each episode's own TMDB runtime, or the
 * series' typical length where TMDB has none. `fallback` is true when a
 * series had no runtime at all and the default was used.
 */
function watchedMinutes(series: Series, w: Record<string, string>): { minutes: number; fallback: boolean } {
  const bySeason = new Map(regularSeasons(series).map((s) => [s.season_number, s]));
  let minutes = 0;
  let fallback = false;
  for (const key of Object.keys(w)) {
    const [s, e] = key.split("-").map(Number);
    const season = bySeason.get(s);
    if (!season || e < 1 || e > season.episode_count) continue; // same episodes watchedCount counts
    const own = season.runtimes?.[e - 1];
    if (own) minutes += own;
    else if (series.episodeRunTime) minutes += series.episodeRunTime;
    else {
      minutes += DEFAULT_RUNTIME_MIN;
      fallback = true;
    }
  }
  return { minutes, fallback };
}

/** Statistics derived strictly from recorded user data. */
export function computeStats(entries: LibraryEntry[], watched: WatchedMap): LibraryStats {
  let episodes = 0;
  let minutes = 0;
  let usedDefault = false;
  const genreMap = new Map<string, { count: number; episodes: number }>();
  const mainMap = new Map<string, { series: number; episodes: number }>();

  for (const entry of entries) {
    const w = watched[entry.tmdbId] ?? {};
    const count = watchedCount(entry.series, w);
    episodes += count;
    if (count > 0) {
      const t = watchedMinutes(entry.series, w);
      minutes += t.minutes;
      if (t.fallback) usedDefault = true;
    }
    if (count > 0 || entry.status === "completed" || entry.status === "caught_up") {
      for (const g of entry.series.genres) {
        const cur = genreMap.get(g) ?? { count: 0, episodes: 0 };
        cur.count += 1;
        cur.episodes += count;
        genreMap.set(g, cur);
      }
      const main = entry.series.genres[0] ?? "Uncategorised";
      const m = mainMap.get(main) ?? { series: 0, episodes: 0 };
      m.series += 1;
      m.episodes += count;
      mainMap.set(main, m);
    }
  }

  return {
    seriesCompleted: entries.filter((e) => e.status === "completed").length,
    seriesWatched: entries.filter((e) => e.status === "completed" || e.status === "caught_up" || watchedCount(e.series, watched[e.tmdbId]) > 0).length,
    episodesWatched: episodes,
    hoursWatched: Math.round(minutes / 6) / 10,
    minutesWatched: Math.round(minutes),
    hoursEstimatedFromDefault: usedDefault,
    byStatus: (["planned", "watching", "caught_up", "completed", "dropped"] as const).map((status) => ({
      status,
      count: entries.filter((e) => e.status === status).length,
    })),
    genres: [...genreMap.entries()]
      .map(([genre, v]) => ({ genre, ...v }))
      .sort((a, b) => b.episodes - a.episodes || b.count - a.count)
      .slice(0, 8),
    mainGenres: [...mainMap.entries()]
      .map(([genre, v]) => ({ genre, ...v }))
      .sort((a, b) => b.episodes - a.episodes || b.series - a.series || a.genre.localeCompare(b.genre)),
  };
}
