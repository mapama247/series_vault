import type { LibraryEntry, WatchedMap } from "@/lib/types";
import { watchedCount } from "./progress";

const DEFAULT_RUNTIME_MIN = 45;

export interface LibraryStats {
  seriesWatched: number;
  seriesCompleted: number;
  episodesWatched: number;
  hoursWatched: number;
  /** Estimated total watch time in whole minutes. */
  minutesWatched: number;
  hoursEstimatedFromDefault: boolean;
  byStatus: { status: string; count: number }[];
  genres: { genre: string; count: number; episodes: number }[];
  /** Each watched series counted once, under its first TMDB genre, so shares add up to 100%. */
  mainGenres: { genre: string; series: number; episodes: number }[];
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
      if (!entry.series.episodeRunTime) usedDefault = true;
      minutes += count * (entry.series.episodeRunTime ?? DEFAULT_RUNTIME_MIN);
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
