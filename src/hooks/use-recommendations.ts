"use client";

import { useEffect, useMemo, useState } from "react";
import { useLibrary } from "@/components/providers/library-provider";
import { fetchJson } from "@/hooks/use-api";
import type { SeriesSummary } from "@/lib/types";

export type RecommendationsResponse = { data: SeriesSummary[]; source: string; seeded: boolean };

interface Stored {
  at: number;
  url: string;
  body: RecommendationsResponse;
}

/** A stored copy younger than this is not refreshed by the background warm-up. */
const FRESH_MS = 6 * 3600_000;

/**
 * Request URL for the current library. It names only the seed candidates
 * (completed and caught-up series, sorted by id), so it stays the same when
 * you add or move other series; the library is filtered out client-side.
 */
function useRecommendationsUrl(): { url: string | null; storageKey: string; library: Set<number> } {
  const { entries, ready, user } = useLibrary();
  return useMemo(() => {
    const seeds = entries
      .filter((e) => e.status === "caught_up" || e.status === "completed")
      .map((e) => e.tmdbId)
      .sort((a, b) => a - b);
    return {
      url: ready ? `/api/tmdb/discover?list=recommended&seeds=${seeds.join(",")}` : null,
      storageKey: `seriesvault:recommendations:v1:${user?.id ?? "local"}`,
      library: new Set(entries.map((e) => e.tmdbId)),
    };
  }, [entries, ready, user]);
}

function readStored(key: string): Stored | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as Stored | null;
  } catch {
    return null;
  }
}

async function refresh(url: string, key: string): Promise<RecommendationsResponse> {
  const body = await fetchJson<RecommendationsResponse>(url);
  // Never keep an empty list: it would hide recommendations until FRESH_MS passes.
  if (body.data.length === 0) return body;
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), url, body } satisfies Stored));
  } catch {
    /* storage full or disabled: the in-memory copy still works */
  }
  return body;
}

/**
 * Recommendations for Discover. Shows the last stored list at once (minus
 * anything now in your library), then swaps in the fresh one when it arrives.
 */
export function useRecommendations() {
  const { url, storageKey, library } = useRecommendationsUrl();
  const [body, setBody] = useState<RecommendationsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!url) return;
    let active = true;
    const stored = readStored(storageKey);
    if (stored?.body.data.length) setBody(stored.body);
    setError(null);
    const hasStored = !!stored?.body.data.length;
    // One automatic retry: a cold server run can fail on a transient upstream error.
    const attempt = (retry: boolean): Promise<void> =>
      refresh(url, storageKey).then(
        (b) => {
          // An empty answer never replaces a good stored list.
          if (active && (b.data.length > 0 || !hasStored)) setBody(b);
        },
        (e: Error) => {
          if (!active) return;
          if (retry) {
            setTimeout(() => void attempt(false), 3000);
            return;
          }
          if (!hasStored) setError(e.message);
        },
      );
    void attempt(true);
    return () => {
      active = false;
    };
  }, [url, storageKey, nonce]);

  const data = useMemo(() => (body ? { ...body, data: body.data.filter((s) => !library.has(s.tmdbId)) } : null), [body, library]);
  return { data, error, retry: () => setNonce((n) => n + 1) };
}

/**
 * Warms the recommendations in the background once the site has loaded, so
 * Discover is ready when you get there. Skips the request while the stored
 * copy for the same library is under FRESH_MS old. Renders nothing.
 */
export function RecommendationsWarmup() {
  const { url, storageKey } = useRecommendationsUrl();
  useEffect(() => {
    if (!url) return;
    const stored = readStored(storageKey);
    if (stored && stored.url === url && stored.body.data.length > 0 && Date.now() - stored.at < FRESH_MS) return;
    // Wait until the page itself has settled.
    const id = setTimeout(() => void refresh(url, storageKey).catch(() => {}), 3000);
    return () => clearTimeout(id);
  }, [url, storageKey]);
  return null;
}
