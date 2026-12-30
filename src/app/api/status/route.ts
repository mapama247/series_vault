import { NextResponse } from "next/server";
import { isTmdbConfigured } from "@/lib/tmdb/client";
import { ratingProviders } from "@/lib/ratings/registry";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/** Which integrations are configured (never returns secret values). */
export async function GET() {
  return NextResponse.json({
    tmdb: isTmdbConfigured(),
    supabase: isSupabaseConfigured(),
    supabaseServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    ratings: ratingProviders.map((p) => ({ id: p.id, name: p.name, configured: p.isConfigured(), via: p.via })),
  });
}
