import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function signedIn() {
  const sb = await getSupabaseServerClient();
  if (!sb) return null;
  const {
    data: { user },
  } = await sb.auth.getUser();
  return user ? { sb, user } : null;
}

/** GET /api/calendar/link: the signed-in user's feed code, or null if none yet. */
export async function GET() {
  const s = await signedIn();
  if (!s) return NextResponse.json({ error: "Sign in to use the calendar feed" }, { status: 401 });
  const { data, error } = await s.sb.from("profiles").select("calendar_token").eq("id", s.user.id).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ token: data?.calendar_token ?? null }, { headers: { "Cache-Control": "private, no-store" } });
}

/** POST /api/calendar/link: create a code, or replace it (the old link stops working). */
export async function POST() {
  const s = await signedIn();
  if (!s) return NextResponse.json({ error: "Sign in to use the calendar feed" }, { status: 401 });
  const token = randomBytes(20).toString("hex");
  const { error } = await s.sb.from("profiles").upsert({ id: s.user.id, calendar_token: token }, { onConflict: "id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ token }, { headers: { "Cache-Control": "private, no-store" } });
}
