"use client";

import Link from "next/link";
import type { LibraryEntry } from "@/lib/types";
import { useLibrary } from "@/components/providers/library-provider";
import { nextUnwatched, progressPercent, totalEpisodes, watchedCount } from "@/lib/library/progress";
import { Progress } from "@/components/ui/progress";
import { episodeCode } from "@/lib/utils";
import { Backdrop, Poster } from "./poster";

export function ContinueCard({ entry }: { entry: LibraryEntry }) {
  const { watchedFor } = useLibrary();
  const w = watchedFor(entry.tmdbId);
  const next = nextUnwatched(entry.series, w);
  const pct = progressPercent(entry.series, w);
  const s = entry.series;
  return (
    <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-ink/[0.06] bg-card">
      <Link href={`/series/${entry.tmdbId}`} className="block">
        <div className="relative aspect-[16/9] overflow-hidden bg-black/40">
          {s.backdropPath ? (
            <Backdrop path={s.backdropPath} alt="" className="transition-transform duration-700 group-hover:scale-[1.04]" />
          ) : (
            <div className="absolute inset-0 flex items-center gap-4 p-4">
              <Poster path={s.posterPath} title={s.title} compact className="w-[72px] shrink-0" sizes="72px" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/30 to-transparent" />
          <div className="absolute inset-x-3 bottom-2 sm:inset-x-5 sm:bottom-3">
            <p className="truncate font-display text-lg leading-tight sm:text-[26px]">{s.title}</p>
          </div>
        </div>
      </Link>
      <div className="space-y-2.5 px-3 pb-3 pt-1 sm:space-y-3 sm:px-5 sm:pb-5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground sm:text-sm">
          <span>
            {next ? (
              <>
                Up next <span className="font-semibold text-foreground">{episodeCode(next.season, next.episode)}</span>
              </>
            ) : (
              "All caught up"
            )}
          </span>
          <span className="tabular-nums">
            {watchedCount(s, w)}/{totalEpisodes(s)}
          </span>
        </div>
        <Progress value={pct} label={`${s.title} progress`} />
      </div>
    </div>
  );
}
