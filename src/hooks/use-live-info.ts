"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { fetchJson } from "@/hooks/use-api";
import type { SeriesLiveInfo } from "@/lib/types";

const CHUNK = 20;
// Shared across views for this page session, keyed by region and series.
const cache = new Map<string, SeriesLiveInfo | null>();
const inflight = new Map<string, Promise<void>>();

/**
 * Live airing status, streaming platforms and IMDb score for many series at once.
 * Returns a map by tmdbId: undefined while loading, null when TMDB had nothing.
 */
export function useLiveInfo(ids: number[]): Record<number, SeriesLiveInfo | null | undefined> {
  const { prefs, loaded } = usePreferences();
  const region = prefs.region;
  const key = ids.join(",");
  const read = () => Object.fromEntries(ids.map((id) => [id, cache.get(`${region}:${id}`)]));
  const [info, setInfo] = useState<Record<number, SeriesLiveInfo | null | undefined>>(read);

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    setInfo(read());
    const missing = ids.filter((id) => !cache.has(`${region}:${id}`) && !inflight.has(`${region}:${id}`));
    const chunks: number[][] = [];
    for (let i = 0; i < missing.length; i += CHUNK) chunks.push(missing.slice(i, i + CHUNK));
    for (const chunk of chunks) {
      const p = fetchJson<{ data: SeriesLiveInfo[] }>(`/api/library/info?ids=${chunk.join(",")}&region=${region}`)
        .then((res) => {
          const got = new Map(res.data.map((d) => [d.tmdbId, d]));
          for (const id of chunk) cache.set(`${region}:${id}`, got.get(id) ?? null);
        })
        .catch(() => {
          for (const id of chunk) cache.set(`${region}:${id}`, null);
        })
        .finally(() => chunk.forEach((id) => inflight.delete(`${region}:${id}`)));
      chunk.forEach((id) => inflight.set(`${region}:${id}`, p));
    }
    // Wait for our own requests and any already running for these ids.
    const waits = [...new Set(ids.map((id) => inflight.get(`${region}:${id}`)).filter(Boolean))] as Promise<void>[];
    void Promise.all(waits).then(() => !cancelled && setInfo(read()));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the id list and region
  }, [key, region, loaded]);

  return info;
}
