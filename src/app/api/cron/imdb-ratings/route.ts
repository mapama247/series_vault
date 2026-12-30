import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { syncImdbRatings } from "@/lib/ratings/imdb-sync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Daily IMDb ratings import, called by the Vercel cron in vercel.json, so new
 * series get a rating within a day of IMDb listing one. When CRON_SECRET is
 * set, Vercel sends it as a Bearer token and anyone else is refused.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const db = getSupabaseAdminClient();
  if (!db) return NextResponse.json({ ok: false, error: "supabase not configured" }, { status: 503 });

  try {
    const result = await syncImdbRatings(db);
    return NextResponse.json({ ok: true, ...result, at: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
