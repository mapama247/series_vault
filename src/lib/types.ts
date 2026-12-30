export const SERIES_STATUSES = ["planned", "watching", "caught_up", "completed", "dropped"] as const;
export type SeriesStatus = (typeof SERIES_STATUSES)[number];

export const STATUS_LABELS: Record<SeriesStatus, string> = {
  planned: "Pending",
  watching: "Watching",
  caught_up: "Caught up",
  completed: "Completed",
  dropped: "Dropped",
};

export const PRIORITY_LABELS = ["None", "Low", "Medium", "High"] as const;
export type Priority = 0 | 1 | 2 | 3;

export interface SeasonInfo {
  season_number: number;
  episode_count: number;
  name: string;
  air_date: string | null;
  poster_path?: string | null;
}

export interface WatchProvider {
  id: number;
  name: string;
  logoPath: string | null;
}

/** Normalised catalogue metadata for a series (TMDB is the source of truth). */
export interface Series {
  tmdbId: number;
  imdbId: string | null;
  tvdbId: number | null;
  title: string;
  originalTitle: string | null;
  overview: string;
  tagline?: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  firstAirDate: string | null;
  lastAirDate: string | null;
  genres: string[];
  networks: string[];
  totalSeasons: number;
  totalEpisodes: number;
  seasons: SeasonInfo[];
  episodeRunTime: number | null;
  inProduction: boolean | null;
  tmdbStatus?: string | null;
  originCountry?: string[];
  createdBy?: string[];
  watchProviders?: WatchProvider[];
  watchProvidersLink?: string | null;
  /** Latest episode that has aired (TMDB), if known. */
  lastEpisodeToAir?: { season: number; episode: number; airDate?: string | null } | null;
  /** Next episode TMDB has scheduled, if any. */
  nextEpisodeToAir?: { season: number; episode: number; airDate: string | null } | null;
}

/** Fast-changing facts shown in library views, fetched live (never stored). */
export interface SeriesLiveInfo {
  tmdbId: number;
  tmdbStatus: string | null;
  inProduction: boolean | null;
  nextEpisodeToAir: { season: number; episode: number; airDate: string | null } | null;
  /** Latest aired episode; undefined when the source does not say. */
  lastEpisodeToAir?: { season: number; episode: number; airDate?: string | null } | null;
  /** Current season list, so stored episode counts can follow new episodes. */
  seasons?: SeasonInfo[];
  totalSeasons?: number;
  totalEpisodes?: number;
  /** Subscription platforms in the user's region. */
  providers: WatchProvider[];
  providersLink: string | null;
  /** Real IMDb rating, or null when IMDb has none. */
  imdbRating: number | null;
}

/** One scheduled episode, from TMDB's season schedule. */
export interface UpcomingRelease {
  tmdbId: number;
  title: string;
  season: number;
  episode: number;
  name: string;
  /** Calendar date (YYYY-MM-DD) in the show's home market. */
  airDate: string;
}

/** Lightweight search/discovery result. */
export interface SeriesSummary {
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  firstAirDate: string | null;
  genres: string[];
  voteAverage?: number | null;
  /** Real IMDb rating, when the server looked it up (recommendations). */
  imdbRating?: number | null;
  /** Library series whose TMDB recommendations included this one, best-rated first (recommendations). */
  recommendedBy?: number[];
}

export interface LibraryEntry {
  tmdbId: number;
  series: Series;
  status: SeriesStatus;
  /** Next episode to watch. */
  currentSeason: number;
  currentEpisode: number;
  notes: string;
  priority: Priority;
  dateAdded: string;
  dateStarted: string | null;
  dateCompleted: string | null;
  lastWatchedAt: string | null;
}

/** watched[tmdbId]["season-episode"] = ISO watched-at timestamp */
export type WatchedMap = Record<number, Record<string, string>>;

/** External rating sources. Only IMDb has an affordable, legitimate data route. */
export type RatingProviderId = "imdb";

export interface RatingValue {
  provider: RatingProviderId;
  scoreType: string;
  label: string;
  score: number;
  scale: 10 | 100;
  voteCount: number | null;
  source: string;
  sourceUrl?: string | null;
  lastUpdated: string;
  manual: boolean;
}

export interface ManualRating {
  tmdbId: number;
  provider: RatingProviderId;
  scoreType: string;
  score: number;
  scale: 10 | 100;
  voteCount: number | null;
  source: string;
  lastUpdated: string;
}

export type SortKey = "imdb" | "title" | "episodes_desc" | "episodes_asc";
export const SORT_KEYS: SortKey[] = ["imdb", "title", "episodes_desc", "episodes_asc"];
export const SORT_LABELS: Record<SortKey, string> = { imdb: "IMDb rating", title: "Title (A–Z)", episodes_desc: "Most episodes", episodes_asc: "Fewest episodes" };

export interface Preferences {
  defaultSort: SortKey;
  theme: "dark" | "light";
  region: string;
  /** True once the user picks a region in Settings, so a changed default never overrides their choice. */
  regionChosen?: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  defaultSort: "imdb",
  theme: "dark",
  region: "ES",
};

export interface LibrarySnapshot {
  version: 1;
  entries: LibraryEntry[];
  watched: WatchedMap;
  manualRatings: ManualRating[];
}
