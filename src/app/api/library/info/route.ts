import { NextResponse, type NextRequest } from "next/server";
import { catalog } from "@/lib/tmdb/catalog";
import { cached, jsonError, upstreamError } from "@/lib/api";

const MAX_IDS = 40;

/**
 * GET /api/library/info?ids=1399,1396&region=ES
 * Airing status, streaming platforms (for the region) and IMDb score for up to 40 series.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ids = [...new Set((sp.get("ids") ?? "").split(",").filter((x) => /^\d{1,9}$/.test(x)).map(Number))];
  if (ids.length === 0) return jsonError("No series ids given", 400);
  if (ids.length > MAX_IDS) return jsonError(`At most ${MAX_IDS} ids per request`, 400);
  const region = /^[A-Za-z]{2}$/.test(sp.get("region") ?? "") ? sp.get("region")!.toUpperCase() : "ES";
  try {
    return NextResponse.json(await catalog.liveInfo(ids, region), { headers: cached(3600) });
  } catch (e) {
    return upstreamError(e);
  }
}
