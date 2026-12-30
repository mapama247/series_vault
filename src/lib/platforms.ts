import type { WatchProvider } from "@/lib/types";

/**
 * One logo per platform: drop resold variants such as "HBO Max Amazon Channel"
 * or "Netflix Standard with Ads" when the platform itself is already listed.
 */
export function distinctPlatforms(list: WatchProvider[]): WatchProvider[] {
  const norm = (n: string) => n.trim().toLowerCase();
  // Movistar's tiers ("Movistar Plus+", "Movistar Plus+ Ficción Total", ...) are one platform.
  const merged = list.map((p) => (norm(p.name).startsWith("movistar") ? { ...p, id: MOVISTAR_ID, name: "Movistar Plus+" } : { ...p, name: p.name.trim() }));
  const unique = merged.filter((p, i) => merged.findIndex((q) => q.id === p.id) === i);
  return unique.filter((p) => !unique.some((q) => q !== p && norm(p.name).startsWith(norm(q.name)) && norm(p.name) !== norm(q.name)));
}

/** TMDB id used for every Movistar Plus+ tier. */
export const MOVISTAR_ID = 149;
