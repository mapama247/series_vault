import { NextResponse, type NextRequest } from "next/server";
import { catalog } from "@/lib/tmdb/catalog";
import { cached, jsonError, upstreamError } from "@/lib/api";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const page = Math.min(Math.max(Number(req.nextUrl.searchParams.get("page") ?? 1) || 1, 1), 500);
  if (q.length < 1) return jsonError("Missing query", 400);
  if (q.length > 120) return jsonError("Query too long", 400);
  try {
    const res = await catalog.search(q, page);
    return NextResponse.json(res, { headers: cached(600) });
  } catch (e) {
    return upstreamError(e);
  }
}
