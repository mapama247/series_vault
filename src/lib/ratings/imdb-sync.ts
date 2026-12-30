import "server-only";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import type { SupabaseClient } from "@supabase/supabase-js";

const DATASET_URL = "https://datasets.imdbws.com/title.ratings.tsv.gz";

/**
 * Imports IMDb ratings for every catalogued series from IMDb's official
 * non-commercial datasets (personal, non-commercial use only). IMDb refreshes
 * the file daily; the cron at /api/cron/imdb-ratings runs this once a day.
 * Same logic as scripts/sync-imdb-ratings.mjs, which runs it by hand.
 */
export async function syncImdbRatings(db: SupabaseClient): Promise<{ series: number; updated: number }> {
  const wanted = new Map<string, string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("series").select("id, imdb_id").not("imdb_id", "is", null).range(from, from + 999);
    if (error) throw new Error(error.message);
    data.forEach((r) => wanted.set(r.imdb_id as string, r.id as string));
    if (data.length < 1000) break;
  }
  if (wanted.size === 0) return { series: 0, updated: 0 };

  const res = await fetch(DATASET_URL, { cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`IMDb dataset download failed: ${res.status}`);
  const lines = createInterface({ input: Readable.fromWeb(res.body as WebReadableStream).pipe(createGunzip()) });

  const now = new Date().toISOString();
  const rows = [];
  for await (const line of lines) {
    const [tconst, avg, votes] = line.split("\t");
    const seriesId = wanted.get(tconst);
    if (!seriesId) continue;
    rows.push({
      series_id: seriesId,
      provider: "imdb",
      score: Number(avg),
      score_type: "user_rating",
      scale: 10,
      vote_count: Number(votes),
      source: "IMDb non-commercial datasets",
      source_url: `https://www.imdb.com/title/${tconst}/`,
      entered_by: null,
      last_updated: now,
    });
  }

  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("ratings").upsert(rows.slice(i, i + 500), { onConflict: "series_id,provider,score_type,entered_by" });
    if (error) throw new Error(error.message);
  }
  return { series: wanted.size, updated: rows.length };
}
