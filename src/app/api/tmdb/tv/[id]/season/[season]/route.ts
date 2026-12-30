import { NextResponse } from "next/server";
import { catalog } from "@/lib/tmdb/catalog";
import { cached, jsonError, parseId, upstreamError } from "@/lib/api";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; season: string }> }) {
  const p = await params;
  const id = parseId(p.id);
  const season = parseId(p.season);
  if (!id || season === null) return jsonError("Invalid id", 400);
  try {
    const res = await catalog.season(id, season);
    if (!res) return jsonError("Season not found", 404);
    return NextResponse.json(res, { headers: cached(3600) });
  } catch (e) {
    return upstreamError(e);
  }
}
