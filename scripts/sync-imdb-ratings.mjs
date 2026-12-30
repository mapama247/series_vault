#!/usr/bin/env node
/**
 * Imports IMDb ratings for every series in the catalogue, and for every title
 * with 1,000+ votes into imdb_ratings, from IMDb's official non-commercial
 * datasets (https://developer.imdb.com/non-commercial-datasets/).
 * Personal / non-commercial use only — see IMDb's licence terms.
 *
 * Usage: npm run ratings:imdb-sync   (needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
 */
import { createClient } from "@supabase/supabase-js";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { readFileSync, existsSync } from "node:fs";
import { Readable } from "node:stream";

for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const wanted = new Map();
for (let from = 0; ; from += 1000) {
  const { data, error } = await db.from("series").select("id, imdb_id").not("imdb_id", "is", null).range(from, from + 999);
  if (error) throw error;
  data.forEach((r) => wanted.set(r.imdb_id, r.id));
  if (data.length < 1000) break;
}
console.log(`Looking up ${wanted.size} series in IMDb datasets…`);

// Same as MIN_DATASET_VOTES in src/lib/ratings/imdb-sync.ts.
const MIN_DATASET_VOTES = 1000;

const res = await fetch("https://datasets.imdbws.com/title.ratings.tsv.gz");
if (!res.ok || !res.body) throw new Error(`Dataset download failed: ${res.status}`);
const lines = createInterface({ input: Readable.fromWeb(res.body).pipe(createGunzip()) });

const now = new Date().toISOString();
const rows = [];
const dataset = [];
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
  if (error) throw error;
}
console.log(`Updated ${rows.length} IMDb ratings.`);

for (let i = 0; i < dataset.length; i += 5000) {
  const { error } = await db.from("imdb_ratings").upsert(dataset.slice(i, i + 5000), { onConflict: "imdb_id" });
  if (error) throw error;
}
console.log(`Stored ${dataset.length} titles with ${MIN_DATASET_VOTES}+ votes in imdb_ratings.`);
