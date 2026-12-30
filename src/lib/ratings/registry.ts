import "server-only";
import type { RatingProvider, ExternalIds, ProviderResult } from "./types";
import { imdbProvider } from "./providers/imdb";
import { storeProviderRatings } from "./store";

export const ratingProviders: RatingProvider[] = [imdbProvider];

export async function fetchAllRatings(ids: ExternalIds): Promise<ProviderResult[]> {
  const results = await Promise.all(
    ratingProviders.map(async (p): Promise<ProviderResult> => {
      try {
        return await p.fetch(ids);
      } catch (e) {
        console.error(`[ratings] ${p.id} failed`, e);
        return {
          provider: p.id,
          name: p.name,
          status: "error",
          values: [],
          message: "Provider temporarily unavailable.",
          attribution: p.name,
          homepage: null,
          fetchedAt: new Date().toISOString(),
        };
      }
    }),
  );
  // Cache non-stored, freshly fetched values for other users / later visits.
  const fresh = results.flatMap((r) => r.values.filter((v) => v.source.includes("OMDb")));
  await storeProviderRatings(ids.tmdbId, fresh).catch((e) => console.error("[ratings] cache write failed", e));
  return results;
}
