"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { Ban, Bookmark, CheckCircle2, Hourglass, Library, PlayCircle } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { ContinueCard } from "@/components/series/continue-card";
import { DiscoverCard, LibraryCard } from "@/components/series/series-card";
import { SectionHeader, Shelf } from "@/components/series/shelf";
import { useApi } from "@/hooks/use-api";
import { useLiveInfo } from "@/hooks/use-live-info";
import { ReleaseCalendar } from "./release-calendar";
import { episodeKey, nextUnwatched } from "@/lib/library/progress";
import type { SeriesSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The "Recommended for you" shelf is switched off for now. Set this to true to
 * bring it back; nothing is requested from the server while it is false.
 */
const SHOW_RECOMMENDATIONS = false;

export function HomeDashboard() {
  const { entries, snapshot, ready, error } = useLibrary();

  // Series stopped partway through a season come first: those are the ones in
  // progress. A series whose next episode starts a new season was most likely
  // finished long ago and has new episodes since. Each group: most recent first.
  const watching = useMemo(() => {
    const midSeason = (e: (typeof entries)[number]) => {
      const watched = snapshot.watched[e.tmdbId] ?? {};
      const next = nextUnwatched(e.series, watched);
      if (!next) return false;
      const season = e.series.seasons.find((s) => s.season_number === next.season);
      return Array.from({ length: season?.episode_count ?? 0 }, (_, i) => i + 1).some((n) => watched[episodeKey(next.season, n)]);
    };
    return entries
      .filter((e) => e.status === "watching")
      .map((e) => ({ e, mid: midSeason(e) }))
      .sort((a, b) => Number(b.mid) - Number(a.mid) || (b.e.lastWatchedAt ?? b.e.dateAdded).localeCompare(a.e.lastWatchedAt ?? a.e.dateAdded))
      .map(({ e }) => e);
  }, [entries, snapshot.watched]);
  const pending = useMemo(() => entries.filter((e) => e.status === "planned"), [entries]);
  const live = useLiveInfo(useMemo(() => pending.map((e) => e.tmdbId).sort((a, b) => a - b), [pending]));
  // Best-rated first, so the shelf doubles as "what to start next"; unrated
  // series go last. Ratings arrive in batches: sort once they all have, so the
  // row re-orders only once instead of shuffling under the user's finger.
  const pendingByRating = useMemo(() => {
    const loaded = pending.every((e) => live[e.tmdbId] !== undefined);
    const rating = (id: number) => (loaded ? (live[id]?.imdbRating ?? -1) : 0);
    return [...pending].sort((a, b) => rating(b.tmdbId) - rating(a.tmdbId) || a.series.title.localeCompare(b.series.title));
  }, [pending, live]);
  const counts = {
    total: entries.length,
    watching: watching.length,
    caughtUp: entries.filter((e) => e.status === "caught_up").length,
    planned: entries.filter((e) => e.status === "planned").length,
    completed: entries.filter((e) => e.status === "completed").length,
    dropped: entries.filter((e) => e.status === "dropped").length,
  };

  // Seed candidates: completed and caught-up series, most recently active
  // first. The server uses every one rated IMDb 8+ as a seed.
  const seeds = useMemo(
    () =>
      entries
        .filter((e) => e.status === "caught_up" || e.status === "completed")
        .sort((a, b) => (b.lastWatchedAt ?? b.dateAdded).localeCompare(a.lastWatchedAt ?? a.dateAdded))
        .map((e) => e.tmdbId),
    [entries],
  );
  const exclude = entries.map((e) => e.tmdbId);
  const recUrl = SHOW_RECOMMENDATIONS && ready ? `/api/tmdb/discover?list=recommended&seeds=${seeds.join(",")}&exclude=${exclude.join(",")}` : null;
  const recs = useApi<{ data: SeriesSummary[]; source: string; seeded: boolean }>(recUrl);
  const seeded = recs.data ? recs.data.seeded : entries.length > 0;
  const titleById = useMemo(() => new Map(entries.map((e) => [e.tmdbId, e.series.title])), [entries]);


  return (
    <div className="mx-auto max-w-[1440px] px-5 sm:px-8">
      <h1 className="sr-only">SeriesVault</h1>
      <Image src="/header.png?v=muted" alt="" width={2400} height={314} unoptimized priority className="mt-4 h-auto w-full select-none sm:mt-6 lg:mt-4" />

      {error && <p className="mt-6 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</p>}

      <section aria-label="Library overview" className="mt-5 sm:mt-8">
        <div className="grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-6">
          <StatTile href="/library" icon={Library} label="In library" value={counts.total} loading={!ready} />
          <StatTile href="/watching" icon={PlayCircle} label="Watching" value={counts.watching} loading={!ready} />
          <StatTile href="/caught-up" icon={Hourglass} label="Caught up" value={counts.caughtUp} loading={!ready} />
          <StatTile href="/pending" icon={Bookmark} label="Pending" value={counts.planned} loading={!ready} />
          <StatTile href="/completed" icon={CheckCircle2} label="Completed" value={counts.completed} loading={!ready} />
          <StatTile href="/library?status=dropped" icon={Ban} label="Dropped" value={counts.dropped} loading={!ready} />
        </div>
      </section>

      {watching.length > 0 && (
        <section className="mt-9 sm:mt-14">
          <SectionHeader eyebrow="Pick up where you left off" title="Continue watching" href="/watching" />
          <div className="grid grid-cols-2 gap-3 sm:gap-5">
            {/* Three rows at most; "See all" opens the full Watching list. */}
            {watching.slice(0, 6).map((e) => (
              <ContinueCard key={e.tmdbId} entry={e} />
            ))}
          </div>
        </section>
      )}

      {pending.length > 0 && (
        <section className="mt-9 sm:mt-14">
          <SectionHeader eyebrow="Saved for later" title="Pending" href="/pending" />
          <Shelf resetKey={pendingByRating.map((e) => e.tmdbId).join(",")}>
            {pendingByRating.map((e) => (
              <LibraryCard key={e.tmdbId} entry={e} info={live[e.tmdbId]} showStatus={false} showPlatforms={false} className="w-[140px] shrink-0 snap-start sm:w-[164px]" />
            ))}
          </Shelf>
        </section>
      )}

      {SHOW_RECOMMENDATIONS && (
        <section className="mt-9 sm:mt-14">
          <SectionHeader
            eyebrow={seeded ? "Based on your best-rated finished series · IMDb 8+" : "Popular this week · IMDb 8+"}
            title={seeded ? "Recommended for you" : "Start with these"}
            href="/search"
          />
          {recs.error ? (
            <div className="rounded-2xl border border-ink/[0.06] bg-card p-6 text-sm text-muted-foreground">
              Recommendations are unavailable right now.{" "}
              <button className="text-primary underline-offset-4 hover:underline" onClick={recs.retry}>
                Try again
              </button>
            </div>
          ) : !recs.data ? (
            <Shelf>
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i} className="w-[140px] shrink-0 sm:w-[164px]">
                  <Skeleton className="aspect-[2/3]" />
                  <Skeleton className="mt-3 h-3.5 w-3/4" />
                </div>
              ))}
            </Shelf>
          ) : recs.data.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No suggestions with an IMDb rating of 8.0 or higher right now. Explore the catalogue in Discover.</p>
          ) : (
            <Shelf>
              {recs.data.data.slice(0, 18).map((r) => (
                <DiscoverCard
                  key={r.tmdbId}
                  item={r}
                  because={r.recommendedBy?.map((id) => titleById.get(id)).filter((t): t is string => !!t)}
                  className="w-[140px] shrink-0 snap-start sm:w-[164px]"
                />
              ))}
            </Shelf>
          )}
          {recs.data?.source === "demo" && <DemoNotice />}
        </section>
      )}

      <ReleaseCalendar />
    </div>
  );
}

function StatTile({ href, icon: Icon, label, value, loading, className }: { href: string; icon: typeof Library; label: string; value: number; loading?: boolean; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("group relative overflow-hidden rounded-2xl border border-ink/[0.06] bg-card p-3 transition-colors hover:border-ink/15 sm:p-5", className)}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">{label}</span>
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 sm:h-4 sm:w-4" />
      </div>
      {loading ? <Skeleton className="mt-2 h-7 w-10 sm:mt-3 sm:h-9 sm:w-12" /> : <p className="mt-1.5 font-display text-[28px] leading-none tabular-nums sm:mt-2 sm:text-[40px]">{value}</p>}
    </Link>
  );
}

export function DemoNotice({ className }: { className?: string }) {
  return (
    <p className={cn("mt-4 text-xs text-muted-foreground", className)}>
      Showing the bundled demo catalogue. Add <code className="rounded bg-ink/5 px-1">TMDB_API_READ_ACCESS_TOKEN</code> to load live TMDB data and posters.{" "}
      <Link href="/settings#integrations" className="text-primary hover:underline">
        Integration status
      </Link>
    </p>
  );
}
