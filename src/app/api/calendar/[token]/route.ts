import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { catalog } from "@/lib/tmdb/catalog";
import { releasesToIcs } from "@/lib/calendar/ics";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The lists the feed follows: series you are watching or waiting on. */
const FOLLOWED = ["watching", "caught_up"];

/**
 * GET /api/calendar/<code>.ics: the user's release calendar, for Google
 * Calendar's "From URL". The code (see /api/calendar/link) is the only key,
 * so an unknown code gets a plain 404 that reveals nothing.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/, "");
  const notFound = () => new NextResponse("Not found", { status: 404 });
  if (!/^[0-9a-f]{40}$/.test(token)) return notFound();

  const db = getSupabaseAdminClient();
  if (!db) return notFound();
  const { data: profile } = await db.from("profiles").select("id").eq("calendar_token", token).maybeSingle();
  if (!profile) return notFound();

  const { data: rows, error } = await db.from("user_series").select("series(tmdb_id)").eq("user_id", profile.id).in("status", FOLLOWED);
  if (error) return new NextResponse("Calendar unavailable", { status: 500 });
  const ids = [...new Set((rows ?? []).map((r) => (r.series as unknown as { tmdb_id: number } | null)?.tmdb_id).filter((x): x is number => typeof x === "number"))];

  // From the first of last month, so recent episodes stay in the calendar.
  const d = new Date();
  const from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  const { data: releases } = ids.length ? await catalog.releases(ids, from) : { data: [] };

  return new NextResponse(releasesToIcs(releases, req.nextUrl.origin), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="seriesvault.ics"',
      // Never cached by a CDN: a reset link must stop working at once.
      "Cache-Control": "private, no-store",
    },
  });
}
