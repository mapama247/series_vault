import { NextResponse, type NextRequest } from "next/server";
import { catalog } from "@/lib/tmdb/catalog";
import { cached, jsonError, upstreamError } from "@/lib/api";

const MAX_IDS = 40;

/**
 * GET /api/library/releases?from=2026-12&ids=1399,94997
 * Episodes from the first day of the current month on (`from` only keys the cache) for up to 40 series, from TMDB's season schedules.
 */
export async function GET(req: NextRequest) {
  const ids = [...new Set((req.nextUrl.searchParams.get("ids") ?? "").split(",").filter((x) => /^\d{1,9}$/.test(x)).map(Number))];
  if (ids.length === 0) return jsonError("No series ids given", 400);
  if (ids.length > MAX_IDS) return jsonError(`At most ${MAX_IDS} ids per request`, 400);
  try {
    return NextResponse.json(await catalog.releases(ids), { headers: cached(3600) });
  } catch (e) {
    return upstreamError(e);
  }
}
