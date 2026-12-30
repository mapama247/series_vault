import { NextResponse } from "next/server";
import { isTmdbConfigured } from "@/lib/tmdb/client";
import { ratingProviders } from "@/lib/ratings/registry";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isOmdbConfigured } from "@/lib/ratings/omdb";

/** Which integrations are configured (never returns secret values). */
export async function GET() {
  return NextResponse.json({
    tmdb: isTmdbConfigured(),
    supabase: isSupabaseConfigured(),
    supabaseServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    omdb: isOmdbConfigured(),
    // Vercel sets VERCEL=1 on its servers; the daily jobs only run there.
    vercel: process.env.VERCEL === "1",
    ratings: ratingProviders.map((p) => ({ id: p.id, name: p.name, configured: p.isConfigured(), via: p.via })),
  });
}
