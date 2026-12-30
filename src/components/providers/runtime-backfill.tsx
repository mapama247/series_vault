"use client";

import { useEffect, useRef } from "react";
import { useLibrary } from "@/components/providers/library-provider";
import { fetchJson } from "@/hooks/use-api";
import { regularSeasons } from "@/lib/library/progress";
import type { Series } from "@/lib/types";

/** True when some season of the stored series has no per-episode runtimes yet. */
const missingRuntimes = (s: Series) => regularSeasons(s).some((x) => !x.runtimes);

/**
 * Series saved before per-episode runtimes existed get them once, in the
 * background, so "Time watched" can add up each episode's real length.
 * Series with watched episodes go first. Renders nothing.
 */
export function RuntimeBackfill() {
  const { entries, ready, refreshSeries, watchedFor } = useLibrary();
  const started = useRef(false);
  // Each refresh changes `entries`, so stopping is tied to unmount, not to re-runs.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || started.current) return;
    const todo = entries
      .filter((e) => missingRuntimes(e.series))
      .sort((a, b) => Object.keys(watchedFor(b.tmdbId)).length - Object.keys(watchedFor(a.tmdbId)).length)
      .map((e) => e.tmdbId);
    started.current = true;
    if (todo.length === 0) return;

    let next = 0;
    const worker = async () => {
      while (alive.current && next < todo.length) {
        const id = todo[next++];
        try {
          const { data, source } = await fetchJson<{ data: Series; source: string }>(`/api/tmdb/tv/${id}?runtimes=1`); // own URL, so no stale cached copy
          if (source === "tmdb" && alive.current) refreshSeries(data);
        } catch {
          /* try again on a later visit */
        }
      }
    };
    void Promise.all(Array.from({ length: 3 }, worker));
  }, [ready, entries, refreshSeries, watchedFor]);

  return null;
}
