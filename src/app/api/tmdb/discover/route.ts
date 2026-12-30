import { NextResponse, type NextRequest } from "next/server";
import { catalog } from "@/lib/tmdb/catalog";
import { cached, upstreamError } from "@/lib/api";

const ids = (v: string | null) =>
  (v ?? "")
    .split(",")
    .filter((x) => /^\d{1,9}$/.test(x))
    .slice(0, 200)
    .map(Number);

/** GET /api/tmdb/discover?list=trending|top_rated|recommended&seeds=1,2&exclude=3,4 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const list = sp.get("list") ?? "trending";
  try {
    if (list === "recommended") {
      return NextResponse.json(await catalog.recommendations(ids(sp.get("seeds")), new Set(ids(sp.get("exclude")))), {
        headers: cached(3600),
      });
    }
    if (list === "top_rated") return NextResponse.json(await catalog.topRated(), { headers: cached(3600 * 6) });
    return NextResponse.json(await catalog.trending(), { headers: cached(3600) });
  } catch (e) {
    return upstreamError(e);
  }
}
