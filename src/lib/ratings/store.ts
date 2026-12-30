import "server-only";
import type { RatingProviderId, RatingValue } from "@/lib/types";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

const LABELS: Record<string, string> = {
  user_rating: "User rating",
};

interface RatingRow {
  provider: RatingProviderId;
  score: number;
  score_type: string;
  scale: 10 | 100;
  vote_count: number | null;
  source: string;
  source_url: string | null;
  last_updated: string;
}

/** Provider-sourced (non-manual) ratings cached in Supabase, if available. */
export async function getStoredProviderRatings(tmdbId: number, provider: RatingProviderId): Promise<RatingValue[]> {
  return (await getStoredProviderRatingsMany([tmdbId], provider)).get(tmdbId) ?? [];
}

/** IDs per query, to keep the PostgREST URL short. */
const BATCH = 150;

/**
 * Same as getStoredProviderRatings for many series at once: one query per
 * BATCH series instead of one per series. Series with no stored rating are
 * absent from the map.
 */
export async function getStoredProviderRatingsMany(tmdbIds: number[], provider: RatingProviderId): Promise<Map<number, RatingValue[]>> {
  const out = new Map<number, RatingValue[]>();
  const admin = getSupabaseAdminClient();
  const ids = [...new Set(tmdbIds)];
  if (!admin || ids.length === 0) return out;
  const chunks = Array.from({ length: Math.ceil(ids.length / BATCH) }, (_, i) => ids.slice(i * BATCH, (i + 1) * BATCH));
  await Promise.all(
    chunks.map(async (chunk) => {
      const { data, error } = await admin
        .from("ratings")
        .select("provider, score, score_type, scale, vote_count, source, source_url, last_updated, series!inner(tmdb_id)")
        .in("series.tmdb_id", chunk)
        .eq("provider", provider)
        // Old rows are still used: a rating from a few weeks ago beats none if
        // the daily dataset sync stops running.
        .is("entered_by", null);
      if (error || !data) return;
      for (const r of data as unknown as (RatingRow & { series: { tmdb_id: number } })[]) {
        const list = out.get(r.series.tmdb_id) ?? [];
        list.push({
          provider: r.provider,
          scoreType: r.score_type,
          label: LABELS[r.score_type] ?? r.score_type,
          score: Number(r.score),
          scale: r.scale,
          voteCount: r.vote_count,
          source: r.source,
          sourceUrl: r.source_url,
          lastUpdated: r.last_updated,
          manual: false,
        });
        out.set(r.series.tmdb_id, list);
      }
    }),
  );
  return out;
}

/**
 * IMDb ratings from the `imdb_ratings` dataset table (titles with 1,000+
 * votes), by IMDb id, BATCH ids per query. Ids not in the table are absent.
 */
export async function getDatasetRatings(imdbIds: string[]): Promise<Map<string, RatingValue>> {
  const out = new Map<string, RatingValue>();
  const admin = getSupabaseAdminClient();
  const ids = [...new Set(imdbIds)];
  if (!admin || ids.length === 0) return out;
  const chunks = Array.from({ length: Math.ceil(ids.length / BATCH) }, (_, i) => ids.slice(i * BATCH, (i + 1) * BATCH));
  await Promise.all(
    chunks.map(async (chunk) => {
      const { data, error } = await admin.from("imdb_ratings").select("imdb_id, rating, votes, updated_at").in("imdb_id", chunk);
      if (error) throw new Error(`imdb_ratings: ${error.message}`);
      for (const r of data as { imdb_id: string; rating: number; votes: number; updated_at: string }[]) {
        out.set(r.imdb_id, {
          provider: "imdb",
          scoreType: "user_rating",
          label: LABELS.user_rating,
          score: Number(r.rating),
          scale: 10,
          voteCount: r.votes,
          source: "IMDb non-commercial datasets",
          sourceUrl: `https://www.imdb.com/title/${r.imdb_id}/`,
          lastUpdated: r.updated_at,
          manual: false,
        });
      }
    }),
  );
  return out;
}

/** Persist freshly fetched provider ratings (service role only). */
export async function storeProviderRatings(tmdbId: number, values: RatingValue[]) {
  const admin = getSupabaseAdminClient();
  if (!admin || values.length === 0) return;
  const { data: series } = await admin.from("series").select("id").eq("tmdb_id", tmdbId).maybeSingle();
  if (!series) return;
  await admin.from("ratings").upsert(
    values.map((v) => ({
      series_id: series.id,
      provider: v.provider,
      score: v.score,
      score_type: v.scoreType,
      scale: v.scale,
      vote_count: v.voteCount,
      source: v.source,
      source_url: v.sourceUrl ?? null,
      entered_by: null,
      last_updated: v.lastUpdated,
    })),
    { onConflict: "series_id,provider,score_type,entered_by" },
  );
}
