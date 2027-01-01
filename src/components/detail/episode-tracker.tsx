"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCheck } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/use-api";
import { episodeKey, nextUnwatched, progressPercent, regularSeasons, totalEpisodes, watchedCount } from "@/lib/library/progress";
import type { SeasonDetails } from "@/lib/tmdb/types";
import type { Series } from "@/lib/types";
import { cn, episodeCode, formatDate } from "@/lib/utils";
import { ErrorBox } from "@/components/search/discover-view";

export function EpisodeTracker({ series }: { series: Series }) {
  const { getEntry, watchedFor, toggleEpisode, setSeasonWatched, addSeries } = useLibrary();
  const entry = getEntry(series.tmdbId);
  const s = entry?.series ?? series;
  const w = watchedFor(series.tmdbId);
  const seasons = regularSeasons(s);
  const next = nextUnwatched(s, w);
  const [season, setSeason] = useState<number>(() => next?.season ?? seasons[0]?.season_number ?? 1);

  // Follow the pointer when it moves to a new season.
  useEffect(() => {
    if (next) setSeason(next.season);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next?.season]);

  const ensureEntry = () => {
    if (!getEntry(series.tmdbId)) addSeries(series, "watching");
  };

  if (seasons.length === 0) {
    return <p className="rounded-2xl border border-ink/[0.06] bg-card p-6 text-sm text-muted-foreground">No episode information is available for this series yet.</p>;
  }

  const total = totalEpisodes(s);
  const count = watchedCount(s, w);
  const pct = progressPercent(s, w);
  const seasonInfo = seasons.find((x) => x.season_number === season) ?? seasons[0];
  const seasonWatched = Array.from({ length: seasonInfo.episode_count }, (_, i) => w[episodeKey(seasonInfo.season_number, i + 1)]).filter(Boolean).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <aside className="h-fit space-y-5 rounded-2xl border border-ink/[0.06] bg-card p-5 lg:sticky lg:top-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Your progress</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-5xl leading-none tabular-nums">{pct}%</span>
            <span className="text-sm text-muted-foreground">
              {count} of {total} episodes
            </span>
          </div>
          <Progress value={pct} className="mt-4" label="Series progress" />
        </div>
        {!entry && <p className="text-xs text-muted-foreground">Marking an episode adds this series to your library as Watching.</p>}
      </aside>

      <section aria-label="Episodes">
        <div className="scrollbar-none -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0" role="tablist" aria-label="Seasons">
          {seasons.map((x) => {
            const done = Array.from({ length: x.episode_count }, (_, i) => w[episodeKey(x.season_number, i + 1)]).filter(Boolean).length;
            const active = x.season_number === season;
            return (
              <button
                key={x.season_number}
                role="tab"
                aria-selected={active}
                onClick={() => setSeason(x.season_number)}
                className={cn(
                  "relative shrink-0 overflow-hidden rounded-full border px-4 py-1.5 text-sm transition-colors",
                  active ? "border-primary/50 bg-primary/10 text-foreground" : "border-ink/[0.07] text-muted-foreground hover:text-foreground",
                )}
              >
                S{x.season_number}
                {done === x.episode_count ? <CheckCheck className="ml-1.5 inline h-3.5 w-3.5 text-status-completed" /> : done > 0 ? <span className="ml-1.5 text-xs opacity-70">{done}/{x.episode_count}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-3xl leading-none">{seasonInfo.name || `Season ${seasonInfo.season_number}`}</h3>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {seasonInfo.episode_count} episodes{seasonInfo.air_date && ` · ${formatDate(seasonInfo.air_date, { year: "numeric", month: "long" })}`} · {seasonWatched} watched
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              ensureEntry();
              setSeasonWatched(series.tmdbId, seasonInfo.season_number, seasonWatched < seasonInfo.episode_count);
            }}
          >
            <CheckCheck /> {seasonWatched < seasonInfo.episode_count ? "Mark season watched" : "Unmark season"}
          </Button>
        </div>
        <SeasonEpisodes
          tmdbId={series.tmdbId}
          season={seasonInfo.season_number}
          count={seasonInfo.episode_count}
          watched={w}
          nextKey={next ? episodeKey(next.season, next.episode) : null}
          onToggle={(e) => {
            ensureEntry();
            toggleEpisode(series.tmdbId, seasonInfo.season_number, e);
          }}
        />
      </section>
    </div>
  );
}

function SeasonEpisodes({
  tmdbId,
  season,
  count,
  watched,
  nextKey,
  onToggle,
}: {
  tmdbId: number;
  season: number;
  count: number;
  watched: Record<string, string>;
  nextKey: string | null;
  onToggle: (episode: number) => void;
}) {
  const { data, error, loading, retry } = useApi<{ data: SeasonDetails; source: string }>(`/api/tmdb/tv/${tmdbId}/season/${season}`);
  const episodes = useMemo(() => {
    const byNumber = new Map((data?.data.episodes ?? []).map((e) => [e.episodeNumber, e]));
    return Array.from({ length: count }, (_, i) => byNumber.get(i + 1) ?? { episodeNumber: i + 1, name: `Episode ${i + 1}`, overview: "", airDate: null, runtime: null, stillPath: null });
  }, [data, count]);

  if (error) return <ErrorBox message="Episode details could not be loaded. You can still track progress." onRetry={retry} />;

  return (
    <ol className="divide-y divide-ink/[0.05] overflow-hidden rounded-2xl border border-ink/[0.06] bg-card">
      {episodes.map((ep) => {
        const key = episodeKey(season, ep.episodeNumber);
        const at = watched[key];
        const isNext = key === nextKey;
        const future = ep.airDate ? new Date(ep.airDate) > new Date() : false;
        return (
          <li key={key} className={cn("group relative flex items-start gap-4 p-4 transition-colors", isNext && "bg-primary/[0.04]")}>
            {/* The button's ::after covers the whole row, so pressing anywhere in the box toggles it. */}
            <button
              type="button"
              onClick={() => onToggle(ep.episodeNumber)}
              aria-pressed={!!at}
              aria-label={`${at ? "Unmark" : "Mark"} ${episodeCode(season, ep.episodeNumber)} as watched`}
              className={cn(
                "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-all after:absolute after:inset-0 after:content-['']",
                at ? "border-primary bg-primary text-primary-foreground" : "border-ink/15 text-transparent group-hover:border-primary/60 group-hover:text-primary/60",
              )}
            >
              <Check className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="text-xs font-semibold tabular-nums text-muted-foreground">{episodeCode(season, ep.episodeNumber)}</span>
                <span className={cn("font-medium", at && "text-muted-foreground")}>{loading && !data ? <Skeleton className="inline-block h-3.5 w-40 align-middle" /> : ep.name}</span>
                {isNext && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold-soft">Up next</span>}
                {future && <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Upcoming</span>}
              </div>
              {ep.overview && <EpisodeSummary text={ep.overview} code={episodeCode(season, ep.episodeNumber)} />}
              <p className="mt-1.5 text-[11px] text-muted-foreground/70">
                {[ep.airDate && formatDate(ep.airDate), ep.runtime && `${ep.runtime} min`].filter(Boolean).join(" · ")}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Two lines of summary, with "Read more" only when the text does not fit. */
function EpisodeSummary({ text, code }: { text: string; code: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const el = ref.current;
    // Only the clamped text can tell whether it overflows.
    if (!el || expanded) return;
    const observer = new ResizeObserver(() => setOverflows(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, text]);

  return (
    <>
      <p ref={ref} className={cn("mt-1.5 text-sm leading-relaxed text-muted-foreground", !expanded && "line-clamp-2")}>
        {text}
      </p>
      {(overflows || expanded) && (
        // Above the row-wide watched button, with padding for an easy tap.
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-label={`${expanded ? "Read less" : "Read more"} about ${code}`}
          className="relative z-10 -mx-3 -my-1 block px-3 py-2 text-xs font-semibold text-foreground/80 hover:text-foreground"
        >
          {expanded ? "Read less" : "Read more"}
        </button>
      )}
    </>
  );
}
