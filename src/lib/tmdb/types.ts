// Subset of the TMDB v3 API response shapes used by SeriesVault.
export interface TmdbTvListItem {
  id: number;
  name: string;
  original_name: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date: string;
  genre_ids: number[];
  vote_average: number;
}

export interface TmdbPaged<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

export interface TmdbTvDetails {
  id: number;
  name: string;
  original_name: string;
  overview: string;
  tagline?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date: string | null;
  last_air_date: string | null;
  genres: { id: number; name: string }[];
  networks: { id: number; name: string }[];
  number_of_seasons: number;
  number_of_episodes: number;
  episode_run_time: number[];
  in_production: boolean;
  status: string;
  origin_country: string[];
  created_by: { name: string }[];
  seasons: { season_number: number; episode_count: number; name: string; air_date: string | null; poster_path: string | null }[];
  last_episode_to_air?: { runtime: number | null; season_number: number; episode_number: number; air_date?: string | null } | null;
  next_episode_to_air?: { season_number: number; episode_number: number; air_date: string | null } | null;
  external_ids?: { imdb_id: string | null; tvdb_id: number | null };
  "watch/providers"?: {
    results: Record<string, { link?: string; flatrate?: { provider_id: number; provider_name: string; logo_path: string }[] }>;
  };
}

export interface TmdbEpisode {
  episode_number: number;
  season_number: number;
  name: string;
  overview: string;
  air_date: string | null;
  runtime: number | null;
  still_path: string | null;
}

export interface TmdbSeason {
  season_number: number;
  name: string;
  overview: string;
  air_date: string | null;
  episodes: TmdbEpisode[];
}

export interface EpisodeInfo {
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  airDate: string | null;
  runtime: number | null;
  stillPath: string | null;
}

export interface SeasonDetails {
  seasonNumber: number;
  name: string;
  overview: string;
  episodes: EpisodeInfo[];
}

export type CatalogSource = "tmdb" | "demo";
