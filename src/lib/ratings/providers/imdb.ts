import "server-only";
import type { RatingProvider, ProviderResult } from "../types";
import { getStoredProviderRatings } from "../store";
import { isOmdbConfigured, omdbByImdbId, parseNumber } from "../omdb";

/**
 * IMDb ratings, in order of preference:
 *  1. Rows imported from IMDb's official non-commercial datasets
 *     (title.ratings.tsv.gz) by `npm run ratings:imdb-sync` into Supabase.
 *  2. OMDb API (licensed key) looked up by IMDb ID.
 */
export const imdbProvider: RatingProvider = {
  id: "imdb",
  name: "IMDb",
  via: "IMDb non-commercial datasets (daily import) or OMDb API",
  isConfigured: () => isOmdbConfigured() || Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),

  async fetch({ tmdbId, imdbId }): Promise<ProviderResult> {
    const base = {
      provider: "imdb" as const,
      name: "IMDb",
      homepage: imdbId ? `https://www.imdb.com/title/${imdbId}/` : null,
      fetchedAt: new Date().toISOString(),
    };
    if (!imdbId) {
      return { ...base, status: "unavailable", values: [], message: "No IMDb ID linked to this series.", attribution: "IMDb" };
    }

    const stored = await getStoredProviderRatings(tmdbId, "imdb");
    if (stored.length) return { ...base, status: "ok", values: stored, attribution: stored[0].source };
    return fetchLive(base, imdbId);
  },
};

/** The OMDb half of imdbProvider.fetch, for callers that already checked the stored rows. */
export async function fetchImdbLive(imdbId: string): Promise<ProviderResult> {
return fetchLive(
  { provider: "imdb", name: "IMDb", homepage: `https://www.imdb.com/title/${imdbId}/`, fetchedAt: new Date().toISOString() },
  imdbId,
);
}

async function fetchLive(base: Pick<ProviderResult, "provider" | "name" | "homepage" | "fetchedAt">, imdbId: string): Promise<ProviderResult> {
  if (!isOmdbConfigured()) {
    return {
      ...base,
      status: "not_configured",
      values: [],
      message: "Set OMDB_API_KEY or run the IMDb dataset sync to load IMDb ratings.",
      attribution: "IMDb",
    };
  }

  const data = await omdbByImdbId(imdbId);
  const score = parseNumber(data?.imdbRating);
  if (score === null) return { ...base, status: "unavailable", values: [], attribution: "IMDb via OMDb API" };
  return {
    ...base,
    status: "ok",
    attribution: "IMDb via OMDb API",
    values: [
      {
        provider: "imdb",
        scoreType: "user_rating",
        label: "User rating",
        score,
        scale: 10,
        voteCount: parseNumber(data?.imdbVotes),
        source: "IMDb via OMDb API",
        sourceUrl: base.homepage,
        lastUpdated: base.fetchedAt,
        manual: false,
      },
    ],
  };
}
