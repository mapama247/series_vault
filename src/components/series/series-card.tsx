"use client";

import Link from "next/link";
import type { LibraryEntry, SeriesLiveInfo, SeriesSummary } from "@/lib/types";
import { progressPercent, watchedCount, totalEpisodes } from "@/lib/library/progress";
import { useLibrary } from "@/components/providers/library-provider";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, yearOf } from "@/lib/utils";
import { Poster } from "./poster";
import { QuickAddIcon } from "./add-to-library";
import { StatusBadge } from "./status-badge";
import { AiringEmoji, ImdbScore, ProviderLogos } from "./live-info";

/** Poster card for catalogue results (search, trending, recommendations). */
/** "Because you watched A", "A and B", "A, B and 2 more". */
function becauseText(titles: string[]): string {
  if (titles.length <= 2) return `Because you watched ${titles.join(" and ")}`;
  return `Because you watched ${titles.slice(0, 2).join(", ")} and ${titles.length - 2} more`;
}

export function DiscoverCard({
  item,
  className,
  priority,
  because,
}: {
  item: SeriesSummary;
  className?: string;
  priority?: boolean;
  /** Titles of the library series that led to this recommendation. */
  because?: string[];
}) {
  const { getEntry } = useLibrary();
  const entry = getEntry(item.tmdbId);
  return (
    <Link href={`/series/${item.tmdbId}`} className={cn("group block", className)}>
      <div className="relative transition-transform duration-300 ease-out group-hover:-translate-y-1">
        <Poster path={item.posterPath} title={item.title} year={yearOf(item.firstAirDate)} priority={priority} className="shadow-[0_18px_40px_-24px_rgb(var(--shadow)/0.6)] transition-shadow group-hover:ring-ink/20" />
        <div className="pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
        <div className="absolute right-2 top-2 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
          <QuickAddIcon tmdbId={item.tmdbId} title={item.title} />
        </div>
        {entry && <StatusBadge status={entry.status} className="absolute left-2 top-2" />}
      </div>
      <div className="mt-3 space-y-0.5 px-0.5">
        <p className="line-clamp-1 text-sm font-medium text-foreground/95 group-hover:text-foreground">{item.title}</p>
        <p className="line-clamp-1 text-xs text-muted-foreground">
          {yearOf(item.firstAirDate)}
          {item.genres.length > 0 && <> · {item.genres.slice(0, 2).join(", ")}</>}
        </p>
        {item.imdbRating != null && (
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-[#B8900A] dark:text-[#F5C518]">IMDb</span> {item.imdbRating.toFixed(1)}
          </p>
        )}
        {because && because.length > 0 && (
          <p className="line-clamp-2 pt-0.5 text-xs italic text-muted-foreground" title={`Because you watched ${because.join(", ")}`}>
            {becauseText(because)}
          </p>
        )}
      </div>
    </Link>
  );
}

/** Poster card for library entries with status and progress. */
export function LibraryCard({
  entry,
  info,
  className,
  showStatus = true,
  showProgress = false,
  showPlatforms = true,
}: {
  entry: LibraryEntry;
  info?: SeriesLiveInfo | null;
  className?: string;
  /** Off inside a single-status section, where the label is implied. */
  showStatus?: boolean;
  /** The progress bar on the poster; only the Watching grid shows it. */
  showProgress?: boolean;
  /** Streaming platform logos; off on Home, where they crowd the shelf. */
  showPlatforms?: boolean;
}) {
  const { watchedFor } = useLibrary();
  const w = watchedFor(entry.tmdbId);
  const pct = progressPercent(entry.series, w);
  const total = totalEpisodes(entry.series);
  return (
    <Link href={`/series/${entry.tmdbId}`} className={cn("group block", className)}>
      <div className="relative transition-transform duration-300 ease-out group-hover:-translate-y-1">
        <Poster path={entry.series.posterPath} title={entry.series.title} year={yearOf(entry.series.firstAirDate)} className="transition-shadow group-hover:ring-ink/20" />
        {showStatus && <StatusBadge status={entry.status} className="absolute left-2 top-2" />}
        {showProgress && total > 0 && (
          <div className="absolute inset-x-2 bottom-2">
            <Progress value={pct} className="h-1 bg-black/50" label={`${entry.series.title} progress`} />
          </div>
        )}
      </div>
      <div className="mt-3 space-y-0.5 px-0.5">
        <p className="line-clamp-1 text-sm font-medium">{entry.series.title}</p>
        {info === undefined ? (
          <p className="text-xs text-muted-foreground">
            {total > 0 ? `${watchedCount(entry.series, w)} / ${total} episodes` : yearOf(entry.series.firstAirDate)}
          </p>
        ) : (
          <div className="flex min-h-[18px] items-center gap-2">
            <ImdbScore info={info} />
            <AiringEmoji info={info} />
            {showPlatforms && <ProviderLogos info={info} max={3} size={18} className="ml-auto" />}
          </div>
        )}
      </div>
    </Link>
  );
}

export function PosterGridSkeleton({ count = 12, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-4 xl:grid-cols-5", className)}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[2/3]" />
          <Skeleton className="mt-3 h-3.5 w-3/4" />
          <Skeleton className="mt-2 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export const POSTER_GRID = "grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-4 xl:grid-cols-5";
