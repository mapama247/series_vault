import { NextResponse, type NextRequest } from "next/server";
import { fetchAllRatings } from "@/lib/ratings/registry";
import { cached, jsonError, parseId } from "@/lib/api";

/** GET /api/ratings?tmdbId=1396&imdbId=tt0903747 */
export async function GET(req: NextRequest) {
  const tmdbId = parseId(req.nextUrl.searchParams.get("tmdbId"));
  const imdbRaw = req.nextUrl.searchParams.get("imdbId");
  const imdbId = imdbRaw && /^tt\d{5,10}$/.test(imdbRaw) ? imdbRaw : null;
  if (!tmdbId) return jsonError("Invalid tmdbId", 400);
  const providers = await fetchAllRatings({ tmdbId, imdbId });
  return NextResponse.json({ providers }, { headers: cached(3600) });
}
