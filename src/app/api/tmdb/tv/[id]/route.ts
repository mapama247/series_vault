import { NextResponse, type NextRequest } from "next/server";
import { catalog } from "@/lib/tmdb/catalog";
import { cached, jsonError, parseId, upstreamError } from "@/lib/api";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return jsonError("Invalid id", 400);
  const region = req.nextUrl.searchParams.get("region")?.slice(0, 2) || undefined;
  try {
    const res = await catalog.details(id, region);
    if (!res) return jsonError("Series not found", 404);
    return NextResponse.json(res, { headers: cached(3600) });
  } catch (e) {
    return upstreamError(e);
  }
}
