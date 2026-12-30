import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Daily keep-alive, called by the Vercel cron in vercel.json. A free Supabase
 * project pauses after 7 days without activity; one cheap query a day prevents it.
 * When CRON_SECRET is set, Vercel sends it as a Bearer token and anyone else is refused.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const db = getSupabaseAdminClient();
  if (!db) return NextResponse.json({ ok: false, error: "supabase not configured" }, { status: 503 });

  const { error } = await db.from("series").select("id").limit(1);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
