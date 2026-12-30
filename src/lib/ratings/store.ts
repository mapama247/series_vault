import "server-only";
import type { RatingProviderId, RatingValue } from "@/lib/types";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

const LABELS: Record<string, string> = {
  user_rating: "User rating",
};

const MAX_AGE_MS = 8 * 24 * 3600 * 1000;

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
 * BATCH series instead of one per series. Series with no fresh stored
 * rating are absent from the map.
 */
export async function getStoredProviderRatingsMany(tmdbIds: number[], provider: RatingProviderId): Promise<Map<number, RatingValue[]>> {
  const out = new Map<number, RatingValue[]>();
  const admin = getSupabaseAdminClient();
  const ids = [...new Set(tmdbIds)];
  if (!admin || ids.length === 0) return out;
  const since = new Date(Date.now() - MAX_AGE_MS).toISOString();
  const chunks = Array.from({ length: Math.ceil(ids.length / BATCH) }, (_, i) => ids.slice(i * BATCH, (i + 1) * BATCH));
  await Promise.all(
    chunks.map(async (chunk) => {
      const { data, error } = await admin
        .from("ratings")
        .select("provider, score, score_type, scale, vote_count, source, source_url, last_updated, series!inner(tmdb_id)")
        .in("series.tmdb_id", chunk)
        .eq("provider", provider)
        .is("entered_by", null)
        // Stale rows fall through to live providers; the dataset sync refreshes weekly.
        .gte("last_updated", since);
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
