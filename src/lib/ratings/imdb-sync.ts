import "server-only";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import type { SupabaseClient } from "@supabase/supabase-js";

const DATASET_URL = "https://datasets.imdbws.com/title.ratings.tsv.gz";

/** Titles with fewer votes are left out of imdb_ratings (and so never recommended). */
export const MIN_DATASET_VOTES = 1000;
const DATASET_BATCH = 5000;

/**
 * Imports IMDb ratings from IMDb's official non-commercial datasets (personal,
 * non-commercial use only), in one pass over the file:
 *  - every catalogued series into `ratings`, whatever its vote count;
 *  - every title with MIN_DATASET_VOTES+ votes into `imdb_ratings`, so
 *    recommendation candidates can be rated without OMDb.
 * IMDb refreshes the file daily; the cron at /api/cron/imdb-ratings runs this
 * once a day. Same logic as scripts/sync-imdb-ratings.mjs, which runs it by hand.
 */
export async function syncImdbRatings(db: SupabaseClient): Promise<{ series: number; updated: number; dataset: number }> {
  const wanted = new Map<string, string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("series").select("id, imdb_id").not("imdb_id", "is", null).range(from, from + 999);
    if (error) throw new Error(error.message);
    data.forEach((r) => wanted.set(r.imdb_id as string, r.id as string));
    if (data.length < 1000) break;
  }

  const res = await fetch(DATASET_URL, { cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`IMDb dataset download failed: ${res.status}`);
  const lines = createInterface({ input: Readable.fromWeb(res.body as WebReadableStream).pipe(createGunzip()) });

  const now = new Date().toISOString();
  const rows = [];
  const dataset: { imdb_id: string; rating: number; votes: number; updated_at: string }[] = [];
  for await (const line of lines) {
    const [tconst, avg, votes] = line.split("\t");
    if (!tconst.startsWith("tt")) continue; // header
    if (Number(votes) >= MIN_DATASET_VOTES) dataset.push({ imdb_id: tconst, rating: Number(avg), votes: Number(votes), updated_at: now });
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
  // ~110k rows: big batches, four at a time, to fit the cron's time limit.
  let next = 0;
  const worker = async () => {
    for (let i = next++ * DATASET_BATCH; i < dataset.length; i = next++ * DATASET_BATCH) {
      const { error } = await db.from("imdb_ratings").upsert(dataset.slice(i, i + DATASET_BATCH), { onConflict: "imdb_id" });
      if (error) throw new Error(`imdb_ratings: ${error.message}`);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { series: wanted.size, updated: rows.length, dataset: dataset.length };
}
