import type { SupabaseClient } from "@supabase/supabase-js";
import type { LibraryEntry, LibrarySnapshot, ManualRating, Series, WatchedMap } from "@/lib/types";
import { episodeKey } from "./progress";
import { emptySnapshot, type LibraryChange, type LibraryRepository } from "./repository";

interface SeriesRow {
  id: string;
  tmdb_id: number;
  imdb_id: string | null;
  tvdb_id: number | null;
  title: string;
  original_title: string | null;
  overview: string | null;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date: string | null;
  last_air_date: string | null;
  genres: string[];
  networks: string[];
  total_seasons: number;
  total_episodes: number;
  seasons: Series["seasons"];
  episode_run_time: number | null;
  in_production: boolean | null;
}

const seriesToRow = (s: Series) => ({
  tmdb_id: s.tmdbId,
  imdb_id: s.imdbId,
  tvdb_id: s.tvdbId,
  title: s.title,
  original_title: s.originalTitle,
  overview: s.overview,
  poster_path: s.posterPath,
  backdrop_path: s.backdropPath,
  first_air_date: s.firstAirDate,
  last_air_date: s.lastAirDate,
  genres: s.genres,
  networks: s.networks,
  total_seasons: s.totalSeasons,
  total_episodes: s.totalEpisodes,
  seasons: s.seasons,
  episode_run_time: s.episodeRunTime,
  in_production: s.inProduction,
});

const rowToSeries = (r: SeriesRow): Series => ({
  tmdbId: r.tmdb_id,
  imdbId: r.imdb_id,
  tvdbId: r.tvdb_id,
  title: r.title,
  originalTitle: r.original_title,
  overview: r.overview ?? "",
  posterPath: r.poster_path,
  backdropPath: r.backdrop_path,
  firstAirDate: r.first_air_date,
  lastAirDate: r.last_air_date,
  genres: r.genres ?? [],
  networks: r.networks ?? [],
  totalSeasons: r.total_seasons,
  totalEpisodes: r.total_episodes,
  seasons: r.seasons ?? [],
  episodeRunTime: r.episode_run_time,
  inProduction: r.in_production,
});

const entryToRow = (e: LibraryEntry, userId: string, seriesId: string) => ({
  user_id: userId,
  series_id: seriesId,
  status: e.status,
  current_season: e.currentSeason,
  current_episode: e.currentEpisode,
  date_added: e.dateAdded,
  last_watched_at: e.lastWatchedAt,
});

/** Fetch every row of a query in pages (PostgREST caps responses at 1000 rows). */
async function selectAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}

/** Supabase-backed repository. Row Level Security scopes every query to the signed-in user. */
export class SupabaseRepository implements LibraryRepository {
  readonly mode = "supabase" as const;
  private seriesIds = new Map<number, string>();

  constructor(private db: SupabaseClient, private userId: string) {}

  async load(): Promise<LibrarySnapshot> {
    const snap = emptySnapshot();
    type UserSeriesRow = {
      status: LibraryEntry["status"];
      current_season: number;
      current_episode: number;
      date_added: string;
      last_watched_at: string | null;
      series: SeriesRow;
    };
    const rows = await selectAll<UserSeriesRow>((a, b) => this.db.from("user_series").select("*, series(*)").range(a, b));
    for (const r of rows) {
      this.seriesIds.set(r.series.tmdb_id, r.series.id);
      snap.entries.push({
        tmdbId: r.series.tmdb_id,
        series: rowToSeries(r.series),
        status: r.status,
        currentSeason: r.current_season,
        currentEpisode: r.current_episode,
        dateAdded: r.date_added,
        lastWatchedAt: r.last_watched_at,
      });
    }

    const tmdbBySeries = new Map([...this.seriesIds].map(([t, s]) => [s, t]));
    const watched = await selectAll<{ series_id: string; season_number: number; episode_number: number; watched_at: string }>((a, b) =>
      this.db.from("watched_episodes").select("series_id, season_number, episode_number, watched_at").range(a, b),
    );
    const map: WatchedMap = {};
    for (const w of watched) {
      const t = tmdbBySeries.get(w.series_id);
      if (t === undefined) continue;
      (map[t] ??= {})[episodeKey(w.season_number, w.episode_number)] = w.watched_at;
    }
    snap.watched = map;

    const ratings = await selectAll<{
      provider: ManualRating["provider"];
      score: number;
      score_type: string;
      scale: 10 | 100;
      vote_count: number | null;
      source: string;
      last_updated: string;
      series: { tmdb_id: number };
    }>((a, b) =>
      this.db
        .from("ratings")
        .select("provider, score, score_type, scale, vote_count, source, last_updated, series!inner(tmdb_id)")
        .eq("entered_by", this.userId)
        .range(a, b),
    );
    snap.manualRatings = ratings.map((r) => ({
      tmdbId: r.series.tmdb_id,
      provider: r.provider,
      scoreType: r.score_type,
      score: Number(r.score),
      scale: r.scale,
      voteCount: r.vote_count,
      source: r.source,
      lastUpdated: r.last_updated,
    }));
    return snap;
  }

  private async ensureSeries(series: Series, force = false): Promise<string> {
    const known = this.seriesIds.get(series.tmdbId);
    if (known && !force) return known;
    const { data, error } = await this.db.from("series").upsert(seriesToRow(series), { onConflict: "tmdb_id" }).select("id").single();
    if (error) throw error;
    this.seriesIds.set(series.tmdbId, data.id);
    return data.id;
  }

  private async saveEntry(entry: LibraryEntry, seriesChanged = false) {
    const seriesId = await this.ensureSeries(entry.series, seriesChanged);
    const { error } = await this.db.from("user_series").upsert(entryToRow(entry, this.userId, seriesId), { onConflict: "user_id,series_id" });
    if (error) throw error;
    return seriesId;
  }

  async commit(change: LibraryChange): Promise<void> {
    switch (change.type) {
      case "upsertEntry":
        await this.saveEntry(change.entry, change.seriesChanged);
        return;

      case "removeEntry": {
        const seriesId = this.seriesIds.get(change.tmdbId);
        if (!seriesId) return;
        const [a, b] = await Promise.all([
          this.db.from("user_series").delete().eq("series_id", seriesId),
          this.db.from("watched_episodes").delete().eq("series_id", seriesId),
        ]);
        if (a.error || b.error) throw a.error ?? b.error;
        return;
      }

      case "restoreEntry": {
        const seriesId = await this.saveEntry(change.entry);
        const eps = Object.entries(change.watched).map(([k, at]) => {
          const [s, e] = k.split("-").map(Number);
          return { user_id: this.userId, series_id: seriesId, season_number: s, episode_number: e, watched_at: at };
        });
        for (let i = 0; i < eps.length; i += 500) {
          const { error } = await this.db
            .from("watched_episodes")
            .upsert(eps.slice(i, i + 500), { onConflict: "user_id,series_id,season_number,episode_number", ignoreDuplicates: true });
          if (error) throw error;
        }
        for (const rating of change.manualRatings) await this.commit({ type: "upsertManualRating", rating });
        return;
      }

      case "setWatched": {
        const seriesId = await this.saveEntry(change.entry);
        if (change.add.length) {
          const { error } = await this.db.from("watched_episodes").upsert(
            change.add.map((e) => ({
              user_id: this.userId,
              series_id: seriesId,
              season_number: e.season,
              episode_number: e.episode,
              watched_at: e.watchedAt,
            })),
            { onConflict: "user_id,series_id,season_number,episode_number", ignoreDuplicates: true },
          );
          if (error) throw error;
        }
        // Group removals by season for fewer round trips.
        const bySeason = new Map<number, number[]>();
        change.remove.forEach((r) => bySeason.set(r.season, [...(bySeason.get(r.season) ?? []), r.episode]));
        for (const [season, episodes] of bySeason) {
          const { error } = await this.db
            .from("watched_episodes")
            .delete()
            .eq("series_id", seriesId)
            .eq("season_number", season)
            .in("episode_number", episodes);
          if (error) throw error;
        }
        return;
      }

      case "upsertManualRating": {
        const seriesId = this.seriesIds.get(change.rating.tmdbId);
        if (!seriesId) throw new Error("Add the series to your library before entering ratings.");
        const r = change.rating;
        const { error } = await this.db.from("ratings").upsert(
          {
            series_id: seriesId,
            provider: r.provider,
            score: r.score,
            score_type: r.scoreType,
            scale: r.scale,
            vote_count: r.voteCount,
            source: r.source,
            entered_by: this.userId,
            last_updated: r.lastUpdated,
          },
          { onConflict: "series_id,provider,score_type,entered_by" },
        );
        if (error) throw error;
        return;
      }

      case "removeManualRating": {
        const seriesId = this.seriesIds.get(change.tmdbId);
        if (!seriesId) return;
        const { error } = await this.db
          .from("ratings")
          .delete()
          .eq("series_id", seriesId)
          .eq("provider", change.provider)
          .eq("score_type", change.scoreType)
          .eq("entered_by", this.userId);
        if (error) throw error;
        return;
      }

      case "replaceAll": {
        const del = await Promise.all([
          this.db.from("user_series").delete().eq("user_id", this.userId),
          this.db.from("watched_episodes").delete().eq("user_id", this.userId),
          this.db.from("ratings").delete().eq("entered_by", this.userId),
        ]);
        const failed = del.find((d) => d.error);
        if (failed) throw failed.error;
        const { entries, watched, manualRatings } = change.snapshot;
        for (const entry of entries) {
          const seriesId = await this.saveEntry(entry, true);
          const eps = Object.entries(watched[entry.tmdbId] ?? {}).map(([k, at]) => {
            const [s, e] = k.split("-").map(Number);
            return { user_id: this.userId, series_id: seriesId, season_number: s, episode_number: e, watched_at: at };
          });
          for (let i = 0; i < eps.length; i += 500) {
            const { error } = await this.db.from("watched_episodes").insert(eps.slice(i, i + 500));
            if (error) throw error;
          }
        }
        for (const rating of manualRatings) await this.commit({ type: "upsertManualRating", rating });
        return;
      }
    }
  }
}
