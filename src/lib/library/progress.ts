import type { LibraryEntry, SeasonInfo, Series, SeriesStatus } from "@/lib/types";

export interface EpisodeRef {
  season: number;
  episode: number;
}

export const episodeKey = (season: number, episode: number) => `${season}-${episode}`;

export function parseEpisodeKey(key: string): EpisodeRef {
  const [s, e] = key.split("-").map(Number);
  return { season: s, episode: e };
}

/** Regular seasons only (specials / season 0 and empty seasons are excluded). */
export function regularSeasons(series: Pick<Series, "seasons">): SeasonInfo[] {
  return [...series.seasons]
    .filter((s) => s.season_number > 0 && s.episode_count > 0)
    .sort((a, b) => a.season_number - b.season_number);
}

export function totalEpisodes(series: Pick<Series, "seasons" | "totalEpisodes">): number {
  const seasons = regularSeasons(series);
  if (seasons.length === 0) return series.totalEpisodes;
  return seasons.reduce((sum, s) => sum + s.episode_count, 0);
}

/** Every regular episode in airing order. */
export function allEpisodes(series: Pick<Series, "seasons">): EpisodeRef[] {
  const out: EpisodeRef[] = [];
  for (const s of regularSeasons(series)) {
    for (let e = 1; e <= s.episode_count; e++) out.push({ season: s.season_number, episode: e });
  }
  return out;
}

export function watchedCount(series: Pick<Series, "seasons">, watched: Record<string, string> = {}): number {
  return allEpisodes(series).reduce((n, ep) => (watched[episodeKey(ep.season, ep.episode)] ? n + 1 : n), 0);
}

/** First episode in airing order that has not been watched, or null if all are. */
export function nextUnwatched(series: Pick<Series, "seasons">, watched: Record<string, string> = {}): EpisodeRef | null {
  return allEpisodes(series).find((ep) => !watched[episodeKey(ep.season, ep.episode)]) ?? null;
}

/** The episode after `ref` in airing order (crossing season boundaries), or null at the end. */
export function episodeAfter(series: Pick<Series, "seasons">, ref: EpisodeRef): EpisodeRef | null {
  const seasons = regularSeasons(series);
  const idx = seasons.findIndex((s) => s.season_number === ref.season);
  if (idx === -1) return null;
  if (ref.episode < seasons[idx].episode_count) return { season: ref.season, episode: ref.episode + 1 };
  const next = seasons[idx + 1];
  return next ? { season: next.season_number, episode: 1 } : null;
}

export function isValidEpisode(series: Pick<Series, "seasons">, ref: EpisodeRef): boolean {
  const season = regularSeasons(series).find((s) => s.season_number === ref.season);
  return !!season && ref.episode >= 1 && ref.episode <= season.episode_count;
}

/** All episodes strictly before `ref` in airing order. */
export function episodesBefore(series: Pick<Series, "seasons">, ref: EpisodeRef): EpisodeRef[] {
  const all = allEpisodes(series);
  const idx = all.findIndex((ep) => ep.season === ref.season && ep.episode === ref.episode);
  return idx === -1 ? all : all.slice(0, idx);
}

export function progressPercent(series: Pick<Series, "seasons" | "totalEpisodes">, watched: Record<string, string> = {}): number {
  const total = totalEpisodes(series);
  if (total === 0) return 0;
  return Math.min(100, Math.round((watchedCount(series, watched) / total) * 100));
}

/**
 * The episode "Mark episode as watched" should record: the entry's current
 * pointer when it is valid and unwatched, otherwise the first unwatched one.
 */
export function episodeToMark(entry: LibraryEntry, watched: Record<string, string> = {}): EpisodeRef | null {
  const pointer = { season: entry.currentSeason, episode: entry.currentEpisode };
  if (isValidEpisode(entry.series, pointer) && !watched[episodeKey(pointer.season, pointer.episode)]) return pointer;
  return nextUnwatched(entry.series, watched);
}

/** TMDB statuses meaning no more episodes will ever come. */
export const FINISHED_TMDB_STATUSES = ["Ended", "Canceled"];

/** Whether a series is over: TMDB status when known, else its stored in-production flag. */
export function isSeriesOver(series: Pick<Series, "tmdbStatus" | "inProduction">): boolean {
  if (series.tmdbStatus) return FINISHED_TMDB_STATUSES.includes(series.tmdbStatus);
  return series.inProduction === false;
}

const isAfter = (e: EpisodeRef, ref: EpisodeRef) => e.season > ref.season || (e.season === ref.season && e.episode > ref.episode);

/** Episodes that have aired, given TMDB's latest aired episode (null = none yet). */
export function airedEpisodes(series: Pick<Series, "seasons">, lastAired: EpisodeRef | null): EpisodeRef[] {
  if (!lastAired) return [];
  return allEpisodes(series).filter((e) => !isAfter(e, lastAired));
}

export interface AiringSyncPlan {
  status?: SeriesStatus;
  /** Watched marks on episodes that have not aired (left by "mark all watched"). */
  remove: EpisodeRef[];
}

/**
 * Where a Watching / Caught up / Completed series belongs, from live TMDB data:
 * - every aired episode watched and the series is over -> Completed
 * - every aired episode watched and more are coming -> Caught up
 * - new episodes aired that you have not seen -> back to Watching
 * Pending and Dropped are never touched. Returns null when nothing changes.
 */
export function planAiringSync(
  entry: Pick<LibraryEntry, "status">,
  series: Pick<Series, "seasons" | "tmdbStatus" | "inProduction">,
  lastAired: EpisodeRef | null,
  watched: Record<string, string>,
): AiringSyncPlan | null {
  if (entry.status !== "watching" && entry.status !== "caught_up" && entry.status !== "completed") return null;
  if (!series.tmdbStatus) return null;
  const over = isSeriesOver(series);
  const remove = over || !lastAired ? [] : Object.keys(watched).map(parseEpisodeKey).filter((e) => isAfter(e, lastAired));
  const aired = airedEpisodes(series, lastAired);
  let status: SeriesStatus | undefined;
  if (aired.length > 0) {
    const seenAll = aired.every((e) => watched[episodeKey(e.season, e.episode)]);
    if (seenAll) status = over ? "completed" : "caught_up";
    // Unseen aired episodes: back to Watching. An ended series you marked
    // Completed without finishing it stays where you put it.
    else if (entry.status === "caught_up" || (!over && entry.status === "completed")) status = "watching";
  }
  if (status === entry.status) status = undefined;
  return status || remove.length > 0 ? { status, remove } : null;
}

/**
 * Derive pointer/status fields after the watched set changed.
 * - Advances the pointer to the next unwatched episode (rolling over seasons).
 * - Marks the series completed once every available episode is watched.
 * - Moves planned series to watching on the first watched episode.
 */
export function deriveProgress(
  entry: LibraryEntry,
  watched: Record<string, string>,
  now: string = new Date().toISOString(),
): Partial<LibraryEntry> {
  const next = nextUnwatched(entry.series, watched);
  const count = watchedCount(entry.series, watched);
  const total = totalEpisodes(entry.series);
  const patch: Partial<LibraryEntry> = {};

  if (next) {
    patch.currentSeason = next.season;
    patch.currentEpisode = next.episode;
  } else if (total > 0) {
    const seasons = regularSeasons(entry.series);
    const last = seasons[seasons.length - 1];
    patch.currentSeason = last.season_number;
    patch.currentEpisode = last.episode_count;
  }

  if (total > 0 && count >= total) {
    // Live TMDB data later refines this (see planAiringSync).
    const target = isSeriesOver(entry.series) ? "completed" : "caught_up";
    if (entry.status !== "completed" && entry.status !== "caught_up") {
      patch.status = target;
      patch.dateCompleted = target === "completed" ? entry.dateCompleted ?? now : null;
    }
  } else if (count > 0 && (entry.status === "planned" || entry.status === "completed")) {
    patch.status = "watching";
    patch.dateCompleted = null;
  }

  if (count > 0 && !entry.dateStarted) patch.dateStarted = now;
  return patch;
}
