"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import type { LibraryEntry, LibrarySnapshot, ManualRating, RatingProviderId, SeasonInfo, Series, SeriesLiveInfo, SeriesStatus } from "@/lib/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { LocalRepository } from "@/lib/library/local-repository";
import { SupabaseRepository } from "@/lib/library/supabase-repository";
import { emptySnapshot, type LibraryChange, type LibraryRepository } from "@/lib/library/repository";
import {
  allEpisodes,
  totalEpisodes,
  watchedCount,
  deriveProgress,
  episodeKey,
  episodeToMark,
  episodesBefore,
  isValidEpisode,
  parseEpisodeKey,
  planAiringSync,
  type EpisodeRef,
} from "@/lib/library/progress";
import { episodeCode } from "@/lib/utils";

type Mode = "local" | "supabase";

interface LibraryContextValue {
  ready: boolean;
  error: string | null;
  mode: Mode;
  user: User | null;
  snapshot: LibrarySnapshot;
  entries: LibraryEntry[];
  getEntry: (tmdbId: number) => LibraryEntry | undefined;
  watchedFor: (tmdbId: number) => Record<string, string>;
  addSeries: (series: Series, status?: SeriesStatus) => void;
  updateEntry: (tmdbId: number, patch: Partial<Omit<LibraryEntry, "tmdbId" | "series">>) => void;
  setStatus: (tmdbId: number, status: SeriesStatus) => void;
  refreshSeries: (series: Series) => void;
  removeEntry: (tmdbId: number) => void;
  markNextWatched: (tmdbId: number) => void;
  toggleEpisode: (tmdbId: number, season: number, episode: number) => void;
  setSeasonWatched: (tmdbId: number, season: number, watched: boolean) => void;
  setProgress: (tmdbId: number, season: number, episode: number) => void;
  resetProgress: (tmdbId: number) => void;
  setManualRating: (rating: Omit<ManualRating, "lastUpdated" | "source"> & { source?: string }) => void;
  removeManualRating: (tmdbId: number, provider: RatingProviderId, scoreType: string) => void;
  replaceAll: (snapshot: LibrarySnapshot) => Promise<void>;
  /** Re-file a series from live TMDB data; resolves false if saving failed. */
  syncAiring: (live: SeriesLiveInfo) => Promise<{ ok: boolean; moved: { title: string; status: SeriesStatus } | null }>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

const now = () => new Date().toISOString();

/** Fields worth re-syncing when TMDB metadata changes. */
const seriesFingerprint = (s: Series) =>
  JSON.stringify([s.posterPath, s.backdropPath, s.imdbId, s.totalEpisodes, s.seasons.map((x) => [x.season_number, x.episode_count, x.runtimes?.length ?? 0]), s.episodeRunTime]);

/** Live season lists carry no runtimes; keep the stored ones for seasons that are still there. */
const keepRuntimes = (live: SeasonInfo[], stored: SeasonInfo[]): SeasonInfo[] =>
  live.map((s) => {
    const runtimes = s.runtimes ?? stored.find((x) => x.season_number === s.season_number)?.runtimes;
    return runtimes ? { ...s, runtimes } : s;
  });

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<LibrarySnapshot>(emptySnapshot);
  const snapRef = useRef(snapshot);
  const repoRef = useRef<LibraryRepository | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("local");
  const [user, setUser] = useState<User | null>(null);

  // Choose the repository: Supabase when configured and signed in, browser storage otherwise.
  useEffect(() => {
    let cancelled = false;
    const sb = getSupabaseBrowserClient();

    const boot = async (u: User | null) => {
      const repo: LibraryRepository = sb && u ? new SupabaseRepository(sb, u.id) : new LocalRepository();
      repoRef.current = repo;
      setMode(repo.mode);
      setUser(u);
      try {
        const data = await repo.load();
        if (cancelled) return;
        snapRef.current = data;
        setSnapshot(data);
        setError(null);
      } catch (e) {
        console.error(e);
        if (!cancelled) setError("Your library could not be loaded. Check your connection and try again.");
      } finally {
        if (!cancelled) setReady(true);
      }
    };

    if (!sb) {
      boot(null);
      return () => {
        cancelled = true;
      };
    }
    sb.auth.getUser().then(({ data }) => boot(data.user));
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") boot(session?.user ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  /** Apply a change optimistically, then persist it (serialised), rolling back on failure. */
  const commit = useCallback((build: (prev: LibrarySnapshot) => { next: LibrarySnapshot; change: LibraryChange } | null): Promise<boolean> => {
    const prev = snapRef.current;
    const result = build(prev);
    if (!result) return Promise.resolve(true);
    snapRef.current = result.next;
    setSnapshot(result.next);
    const run = queueRef.current.then(async () => {
      try {
        await repoRef.current?.commit(result.change, result.next);
        return true;
      } catch (e) {
        console.error(e);
        const msg = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : "";
        toast.error(
          msg.includes("caught_up")
            ? "Caught up needs a database update: run the latest Supabase migration (add_caught_up_status)."
            : msg || "Could not save your change.",
        );
        snapRef.current = prev;
        setSnapshot(prev);
        return false;
      }
    });
    queueRef.current = run.then(() => undefined);
    return run;
  }, []);

  const withEntry = (prev: LibrarySnapshot, tmdbId: number, entry: LibraryEntry): LibrarySnapshot => ({
    ...prev,
    entries: prev.entries.map((e) => (e.tmdbId === tmdbId ? entry : e)),
  });

  const getEntry = useCallback((tmdbId: number) => snapshot.entries.find((e) => e.tmdbId === tmdbId), [snapshot.entries]);
  const watchedFor = useCallback((tmdbId: number) => snapshot.watched[tmdbId] ?? {}, [snapshot.watched]);

  const addSeries = useCallback<LibraryContextValue["addSeries"]>(
    (series, status = "planned") => {
      if (snapRef.current.entries.some((e) => e.tmdbId === series.tmdbId)) {
        toast.message(`${series.title} is already in your library`);
        return;
      }
      commit((prev) => {
        const t = now();
        const entry: LibraryEntry = {
          tmdbId: series.tmdbId,
          series,
          status,
          currentSeason: 1,
          currentEpisode: 1,
          dateAdded: t,
          lastWatchedAt: null,
        };
        return { next: { ...prev, entries: [entry, ...prev.entries] }, change: { type: "upsertEntry", entry, seriesChanged: true } };
      });
      if (status === "completed" || status === "caught_up") markAllWatchedRef.current(series.tmdbId);
      toast.success(`Added ${series.title}`, { description: status === "planned" ? "Saved to Pending" : `Status: ${status}` });
    },
    [commit],
  );

  const updateEntry = useCallback<LibraryContextValue["updateEntry"]>(
    (tmdbId, patch) => {
      commit((prev) => {
        const cur = prev.entries.find((e) => e.tmdbId === tmdbId);
        if (!cur) return null;
        const entry = { ...cur, ...patch };
        return { next: withEntry(prev, tmdbId, entry), change: { type: "upsertEntry", entry } };
      });
    },
    [commit],
  );

  const refreshSeries = useCallback<LibraryContextValue["refreshSeries"]>(
    (series) => {
      commit((prev) => {
        const cur = prev.entries.find((e) => e.tmdbId === series.tmdbId);
        if (!cur) return null;
        const fresh = { ...series, seasons: keepRuntimes(series.seasons, cur.series.seasons) };
        if (seriesFingerprint(cur.series) === seriesFingerprint(fresh)) return null;
        const entry = { ...cur, series: { ...fresh, watchProviders: undefined, watchProvidersLink: undefined } };
        return { next: withEntry(prev, series.tmdbId, entry), change: { type: "upsertEntry", entry, seriesChanged: true } };
      });
    },
    [commit],
  );

  const removeEntry = useCallback<LibraryContextValue["removeEntry"]>(
    (tmdbId) => {
      const before = snapRef.current;
      const index = before.entries.findIndex((e) => e.tmdbId === tmdbId);
      const cur = before.entries[index];
      if (!cur) return;
      const keptWatched = before.watched[tmdbId] ?? {};
      const keptRatings = before.manualRatings.filter((r) => r.tmdbId === tmdbId);
      commit((prev) => {
        const watched = { ...prev.watched };
        delete watched[tmdbId];
        return {
          next: {
            ...prev,
            entries: prev.entries.filter((e) => e.tmdbId !== tmdbId),
            watched,
            manualRatings: prev.manualRatings.filter((r) => r.tmdbId !== tmdbId),
          },
          change: { type: "removeEntry", tmdbId },
        };
      });
      const undo = () =>
        commit((prev) => {
          if (prev.entries.some((e) => e.tmdbId === tmdbId)) return null; // already back in the library
          const entries = [...prev.entries];
          entries.splice(Math.min(index, entries.length), 0, cur);
          return {
            next: {
              ...prev,
              entries,
              watched: { ...prev.watched, [tmdbId]: keptWatched },
              manualRatings: [...prev.manualRatings, ...keptRatings],
            },
            change: { type: "restoreEntry", entry: cur, watched: keptWatched, manualRatings: keptRatings },
          };
        }).then((ok) => ok && toast.success(`Restored ${cur.series.title}`));
      toast(`Removed ${cur.series.title}`, { action: { label: "Undo", onClick: undo }, duration: 8000 });
    },
    [commit],
  );

  /** Core watched-set mutation: recomputes pointer/status and persists the diff. */
  const applyWatched = useCallback(
    (tmdbId: number, mutate: (w: Record<string, string>, entry: LibraryEntry) => { add: EpisodeRef[]; remove: EpisodeRef[] }) => {
      let resultEntry: LibraryEntry | null = null;
      let before: LibraryEntry | null = null;
      commit((prev) => {
        const cur = prev.entries.find((e) => e.tmdbId === tmdbId);
        if (!cur) return null;
        before = cur;
        const w = { ...(prev.watched[tmdbId] ?? {}) };
        const { add, remove } = mutate(w, cur);
        if (add.length === 0 && remove.length === 0) return null;
        const t = now();
        const added = add.map((a) => ({ ...a, watchedAt: t }));
        added.forEach((a) => (w[episodeKey(a.season, a.episode)] = t));
        remove.forEach((r) => delete w[episodeKey(r.season, r.episode)]);
        const entry: LibraryEntry = { ...cur, ...deriveProgress(cur, w), lastWatchedAt: add.length ? t : cur.lastWatchedAt };
        resultEntry = entry;
        return {
          next: { ...withEntry(prev, tmdbId, entry), watched: { ...prev.watched, [tmdbId]: w } },
          change: { type: "setWatched", entry, add: added, remove },
        };
      });
      return { entry: resultEntry as LibraryEntry | null, before: before as LibraryEntry | null };
    },
    [commit],
  );

  /** Mark every episode of a library series as watched (used for "Completed"). */
  const markAllWatched = useCallback(
    (tmdbId: number) => {
      applyWatched(tmdbId, (w, entry) => ({ add: allEpisodes(entry.series).filter((e) => !w[episodeKey(e.season, e.episode)]), remove: [] }));
    },
    [applyWatched],
  );

  const setStatus = useCallback<LibraryContextValue["setStatus"]>(
    (tmdbId, status) => {
      const cur = snapRef.current.entries.find((e) => e.tmdbId === tmdbId);
      if (!cur || cur.status === status) return;
      updateEntry(tmdbId, { status });
      // Completed and Caught up mean every episode was watched; episodes that
      // have not aired yet are unmarked again by syncAiring.
      if (status === "completed" || status === "caught_up") markAllWatched(tmdbId);
    },
    [updateEntry, markAllWatched],
  );

  const toggleEpisode = useCallback<LibraryContextValue["toggleEpisode"]>(
    (tmdbId, season, episode) => {
      applyWatched(tmdbId, (w, entry) => {
        const ref = { season, episode };
        if (!isValidEpisode(entry.series, ref)) return { add: [], remove: [] };
        return w[episodeKey(season, episode)] ? { add: [], remove: [ref] } : { add: [ref], remove: [] };
      });
    },
    [applyWatched],
  );

  const markNextWatched = useCallback<LibraryContextValue["markNextWatched"]>(
    (tmdbId) => {
      let marked: EpisodeRef | null = null;
      const { entry, before } = applyWatched(tmdbId, (w, cur) => {
        marked = episodeToMark(cur, w);
        return marked ? { add: [marked], remove: [] } : { add: [], remove: [] };
      });
      if (!entry || !marked || !before) {
        toast.message("All available episodes are already watched");
        return;
      }
      const m = marked as EpisodeRef;
      const title = entry.series.title;
      if (entry.status === "completed" && before.status !== "completed") {
        toast.success(`${title} completed`, { description: "Every episode is watched." });
      } else if (entry.status === "caught_up" && before.status !== "caught_up") {
        toast.success(`Caught up on ${title}`, { description: "You have seen every episode so far." });
      } else {
        toast.success(`${episodeCode(m.season, m.episode)} watched`, {
          description: `${title} · up next ${episodeCode(entry.currentSeason, entry.currentEpisode)}`,
          action: { label: "Undo", onClick: () => toggleEpisode(tmdbId, m.season, m.episode) },
        });
      }
    },
    [applyWatched, toggleEpisode],
  );

  const markAllWatchedRef = useRef(markAllWatched);
  markAllWatchedRef.current = markAllWatched;

  // One-time repair per load: series already marked Completed get every episode
  // marked as watched, so their progress matches their status.
  const repairedRef = useRef<LibraryRepository | null>(null);
  useEffect(() => {
    if (!ready || repairedRef.current === repoRef.current) return;
    repairedRef.current = repoRef.current;
    const pending = snapRef.current.entries.filter(
      (e) => e.status === "completed" && totalEpisodes(e.series) > 0 && watchedCount(e.series, snapRef.current.watched[e.tmdbId]) < totalEpisodes(e.series),
    );
    pending.forEach((e) => markAllWatched(e.tmdbId));
  }, [ready, mode, markAllWatched]);

  const syncAiring = useCallback<LibraryContextValue["syncAiring"]>(
    async (live) => {
      const cur = snapRef.current.entries.find((e) => e.tmdbId === live.tmdbId);
      if (!cur || !live.tmdbStatus || live.lastEpisodeToAir === undefined) return { ok: true, moved: null };
      const series: Series = {
        ...cur.series,
        tmdbStatus: live.tmdbStatus,
        inProduction: live.inProduction,
        nextEpisodeToAir: live.nextEpisodeToAir,
        lastEpisodeToAir: live.lastEpisodeToAir,
        ...(live.seasons?.length
          ? { seasons: keepRuntimes(live.seasons, cur.series.seasons), totalSeasons: live.totalSeasons ?? cur.series.totalSeasons, totalEpisodes: live.totalEpisodes ?? cur.series.totalEpisodes }
          : {}),
      };
      // Follow TMDB's season list so new episodes show up in progress and the tracker.
      if (seriesFingerprint(series) !== seriesFingerprint(cur.series)) {
        const ok = await commit((prev) => {
          const e = prev.entries.find((x) => x.tmdbId === cur.tmdbId);
          return e ? { next: withEntry(prev, cur.tmdbId, { ...e, series }), change: { type: "upsertEntry", entry: { ...e, series }, seriesChanged: true } } : null;
        });
        if (!ok) return { ok: false, moved: null };
      } else if (JSON.stringify(series) !== JSON.stringify(cur.series)) {
        // Status fields are not stored; keep them in memory only.
        const next = withEntry(snapRef.current, cur.tmdbId, { ...cur, series });
        snapRef.current = next;
        setSnapshot(next);
      }

      const entryNow = snapRef.current.entries.find((e) => e.tmdbId === cur.tmdbId);
      if (!entryNow) return { ok: true, moved: null };
      const watchedNow = snapRef.current.watched[cur.tmdbId] ?? {};
      const plan = planAiringSync(entryNow, series, live.lastEpisodeToAir, watchedNow);
      if (!plan) return { ok: true, moved: null };
      const ok = await commit((prev) => {
        const e = prev.entries.find((x) => x.tmdbId === cur.tmdbId);
        if (!e) return null;
        const w = { ...(prev.watched[cur.tmdbId] ?? {}) };
        plan.remove.forEach((r) => delete w[episodeKey(r.season, r.episode)]);
        const status = plan.status ?? e.status;
        const entry: LibraryEntry = {
          ...e,
          ...deriveProgress(e, w),
          status,
        };
        const next = { ...withEntry(prev, cur.tmdbId, entry), watched: { ...prev.watched, [cur.tmdbId]: w } };
        return plan.remove.length > 0
          ? { next, change: { type: "setWatched", entry, add: [], remove: plan.remove } }
          : { next, change: { type: "upsertEntry", entry } };
      });
      return { ok, moved: ok && plan.status ? { title: cur.series.title, status: plan.status } : null };
    },
    [commit],
  );

  const setSeasonWatched = useCallback<LibraryContextValue["setSeasonWatched"]>(
    (tmdbId, season, watched) => {
      applyWatched(tmdbId, (w, entry) => {
        const eps = allEpisodes(entry.series).filter((e) => e.season === season);
        return watched
          ? { add: eps.filter((e) => !w[episodeKey(e.season, e.episode)]), remove: [] }
          : { add: [], remove: eps.filter((e) => w[episodeKey(e.season, e.episode)]) };
      });
    },
    [applyWatched],
  );

  /** Manual correction: everything before (season, episode) watched, the rest unwatched. */
  const setProgress = useCallback<LibraryContextValue["setProgress"]>(
    (tmdbId, season, episode) => {
      const { entry } = applyWatched(tmdbId, (w, cur) => {
        const target = { season, episode };
        if (!isValidEpisode(cur.series, target)) return { add: [], remove: [] };
        const beforeSet = new Set(episodesBefore(cur.series, target).map((e) => episodeKey(e.season, e.episode)));
        const add = [...beforeSet].filter((k) => !w[k]).map(parseEpisodeKey);
        const remove = Object.keys(w).filter((k) => !beforeSet.has(k)).map(parseEpisodeKey);
        return { add, remove };
      });
      if (entry) toast.success(`Progress set — next up ${episodeCode(season, episode)}`);
    },
    [applyWatched],
  );

  const resetProgress = useCallback<LibraryContextValue["resetProgress"]>(
    (tmdbId) => {
      applyWatched(tmdbId, (w) => ({ add: [], remove: Object.keys(w).map(parseEpisodeKey) }));
    },
    [applyWatched],
  );

  const setManualRating = useCallback<LibraryContextValue["setManualRating"]>(
    (r) => {
      commit((prev) => {
        const rating: ManualRating = { ...r, source: r.source ?? "Entered manually", lastUpdated: now() };
        const rest = prev.manualRatings.filter((m) => !(m.tmdbId === r.tmdbId && m.provider === r.provider && m.scoreType === r.scoreType));
        return { next: { ...prev, manualRatings: [...rest, rating] }, change: { type: "upsertManualRating", rating } };
      });
    },
    [commit],
  );

  const removeManualRating = useCallback<LibraryContextValue["removeManualRating"]>(
    (tmdbId, provider, scoreType) => {
      commit((prev) => ({
        next: {
          ...prev,
          manualRatings: prev.manualRatings.filter((m) => !(m.tmdbId === tmdbId && m.provider === provider && m.scoreType === scoreType)),
        },
        change: { type: "removeManualRating", tmdbId, provider, scoreType },
      }));
    },
    [commit],
  );

  const replaceAll = useCallback<LibraryContextValue["replaceAll"]>(
    (next) => commit(() => ({ next, change: { type: "replaceAll", snapshot: next } })).then(() => undefined),
    [commit],
  );

  const value = useMemo<LibraryContextValue>(
    () => ({
      ready,
      error,
      mode,
      user,
      snapshot,
      entries: snapshot.entries,
      getEntry,
      watchedFor,
      addSeries,
      updateEntry,
      setStatus,
      refreshSeries,
      removeEntry,
      markNextWatched,
      toggleEpisode,
      setSeasonWatched,
      setProgress,
      resetProgress,
      setManualRating,
      removeManualRating,
      replaceAll,
      syncAiring,
    }),
    [ready, error, mode, user, snapshot, getEntry, watchedFor, addSeries, updateEntry, setStatus, refreshSeries, removeEntry, markNextWatched, toggleEpisode, setSeasonWatched, setProgress, resetProgress, setManualRating, removeManualRating, replaceAll, syncAiring],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside LibraryProvider");
  return ctx;
}
