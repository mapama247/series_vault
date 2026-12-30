import "server-only";

/**
 * OMDb (https://www.omdbapi.com) is a licensed, key-based API that exposes
 * IMDb's user rating and votes. Looked up strictly by IMDb ID.
 */
export interface OmdbTitle {
  Response: "True" | "False";
  Error?: string;
  imdbID: string;
  imdbRating?: string;
  imdbVotes?: string;
  Ratings?: { Source: string; Value: string }[];
}

export function isOmdbConfigured() {
  return Boolean(process.env.OMDB_API_KEY);
}

export async function omdbByImdbId(imdbId: string): Promise<OmdbTitle | null> {
  const key = process.env.OMDB_API_KEY;
  if (!key) return null;
  const url = new URL("https://www.omdbapi.com/");
  url.searchParams.set("i", imdbId);
  url.searchParams.set("apikey", key);
  // Ratings move by tenths over weeks: cache for 7 days.
  const res = await fetch(url, { next: { revalidate: 86_400 * 7 } });
  if (!res.ok) throw new Error(`OMDb ${res.status}`);
  const data = (await res.json()) as OmdbTitle;
  return data.Response === "True" ? data : null;
}

export const parseNumber = (v: string | undefined): number | null => {
  if (!v || v === "N/A") return null;
  const n = Number(v.replace(/[,%]/g, "").split("/")[0]);
  return Number.isFinite(n) ? n : null;
};
