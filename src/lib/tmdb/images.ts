export type PosterSize = "w154" | "w185" | "w342" | "w500" | "w780" | "original";
export type BackdropSize = "w300" | "w780" | "w1280" | "original";

const IMAGE_BASE = "https://image.tmdb.org/t/p";

export function tmdbImage(path: string | null | undefined, size: PosterSize | BackdropSize = "w500"): string | null {
  return path ? `${IMAGE_BASE}/${size}${path}` : null;
}
