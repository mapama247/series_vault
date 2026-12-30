import { NextResponse } from "next/server";

export function jsonError(message: string, status = 500) {
  return NextResponse.json({ error: message }, { status });
}

export function parseId(value: string | null | undefined): number | null {
  if (!value || !/^\d{1,9}$/.test(value)) return null;
  return Number(value);
}

export function cached(maxAge: number) {
  return { "Cache-Control": `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 4}` };
}

export function upstreamError(e: unknown) {
  console.error("[api] upstream error", e);
  return jsonError("The catalogue service is temporarily unavailable. Please try again.", 502);
}
