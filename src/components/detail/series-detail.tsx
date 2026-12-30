"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Backdrop, Poster, ProviderLogo } from "@/components/series/poster";
import { LibraryStatusControl } from "@/components/series/add-to-library";
import { useApi } from "@/hooks/use-api";
import { progressPercent, regularSeasons, totalEpisodes } from "@/lib/library/progress";
import type { CatalogSource } from "@/lib/tmdb/types";
import type { Series } from "@/lib/types";
import { formatDate, yearOf } from "@/lib/utils";
import { EpisodeTracker } from "./episode-tracker";
import { RatingsStrip } from "./ratings-panel";
import { distinctPlatforms } from "@/lib/platforms";
import { AiringNote } from "@/components/series/live-info";

export function SeriesDetail({ initial, source, tmdbId }: { initial: Series | null; source: CatalogSource | null; tmdbId: number }) {
  const { getEntry, refreshSeries, watchedFor, ready } = useLibrary();
  const { prefs } = usePreferences();
  const entry = getEntry(tmdbId);

  // Watch providers depend on the user's region preference.
  const regional = useApi<{ data: Series; source: CatalogSource }>(source === "tmdb" ? `/api/tmdb/tv/${tmdbId}?region=${prefs.region}` : null);
  const live = regional.data?.data ?? initial;
  const series = live ?? entry?.series ?? null;

  // Keep the stored library copy in sync with live TMDB metadata.
  useEffect(() => {
    if (ready && entry && initial && source === "tmdb") refreshSeries(initial);
  }, [ready, entry, initial, source, refreshSeries]);

  // Two lines: when it aired and how big it is, then the typical episode length.
  const meta = useMemo(() => {
    if (!series) return { size: [], runtime: null };
    const seasons = regularSeasons(series).length || series.totalSeasons;
    return {
      size: [
        yearOf(series.firstAirDate) + (series.lastAirDate && !series.inProduction && yearOf(series.lastAirDate) !== yearOf(series.firstAirDate) ? `–${yearOf(series.lastAirDate)}` : series.inProduction ? "–" : ""),
        `${seasons} season${seasons === 1 ? "" : "s"}`,
        `${totalEpisodes(series)} episodes`,
      ].filter(Boolean) as string[],
      runtime: series.episodeRunTime ? `About ${series.episodeRunTime} min per episode` : null,
    };
  }, [series]);

  if (!series) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="font-display text-4xl">Series not found</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {ready ? "This series is not in the catalogue." : "Loading…"}
          {source === null && ready && " In demo mode only the bundled titles are available — add a TMDB key for the full catalogue."}
        </p>
        <Button className="mt-6" asChild>
          <Link href="/search">Back to Discover</Link>
        </Button>
      </div>
    );
  }

  const w = watchedFor(tmdbId);
  const pct = progressPercent(series, w);

  return (
    <div>
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10 h-[560px] sm:h-[620px]">
          {series.backdropPath ? (
            <Backdrop path={series.backdropPath} alt="" priority className="opacity-70" />
          ) : (
            <div className="grain absolute inset-0 bg-[radial-gradient(ellipse_at_70%_0%,rgb(var(--gold)/0.12),transparent_60%)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/75 to-background/10" />
          <div className="absolute inset-0 bg-gradient-to-r from-background/90 via-background/30 to-transparent" />
        </div>
        <div className="mx-auto max-w-[1440px] px-5 pt-1 sm:px-8 sm:pt-5 lg:pt-2">
          <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={() => history.length > 1 ? history.back() : (location.href = "/library")}>
            <ArrowLeft /> Back
          </Button>
          <div className="flex flex-col gap-4 pb-6 pt-1 sm:gap-8 sm:pb-10 sm:pt-[14vh] md:flex-row md:items-end md:pt-[180px]">
            <Poster path={series.posterPath} title={series.title} year={yearOf(series.firstAirDate)} priority sizes="(max-width: 768px) 40vw, 260px" className="w-[150px] shrink-0 shadow-[0_30px_60px_-20px_rgb(var(--shadow)/0.6)] sm:w-[200px] md:w-[240px]" />
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-5xl leading-[0.92] tracking-tight text-balance sm:text-6xl lg:text-7xl">{series.title}</h1>
              {series.originalTitle && series.originalTitle !== series.title && <p className="mt-2 text-sm italic text-foreground/60">{series.originalTitle}</p>}
              {series.genres.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 sm:mt-4">
                  {series.genres.map((g) => (
                    <Badge key={g} variant="outline" className="border-ink/15 bg-background/30 text-foreground/80 backdrop-blur">
                      {g}
                    </Badge>
                  ))}
                </div>
              )}
              <p className="mt-3 text-sm text-foreground/70 sm:mt-4">{meta.size.join("  ·  ")}</p>
              {meta.runtime && <p className="mt-1 text-sm text-foreground/70">{meta.runtime}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3 sm:mt-5">
                <RatingsStrip series={series} />
                <WatchLogos series={series} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-6 sm:gap-3">
                <LibraryStatusControl tmdbId={tmdbId} series={series} size="lg" />
                <AiringNote series={series} />
              </div>
              {entry && totalEpisodes(series) > 0 && (
                <div className="mt-4 flex max-w-md items-center gap-3 sm:mt-6">
                  <Progress value={pct} label="Series progress" />
                  <span className="shrink-0 text-xs tabular-nums text-foreground/70">{pct}%</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] px-5 sm:px-8">
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="episodes">Episodes</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">
            <Overview series={series} />
          </TabsContent>
          <TabsContent value="episodes">
            <EpisodeTracker series={series} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function Overview({ series }: { series: Series }) {
  const details: [string, React.ReactNode][] = [
    ["First aired", formatDate(series.firstAirDate, { year: "numeric", month: "long", day: "numeric" })],
    ["Last aired", formatDate(series.lastAirDate, { year: "numeric", month: "long", day: "numeric" })],
    ["Status", series.tmdbStatus ?? (series.inProduction ? "In production" : "—")],
    ["Network", series.networks.join(", ") || "—"],
    ["Created by", series.createdBy?.length ? series.createdBy.join(", ") : "—"],
    ["Country", series.originCountry?.join(", ") || "—"],
    ["Seasons", String(regularSeasons(series).length || series.totalSeasons)],
    ["Episodes", String(totalEpisodes(series))],
    ["Episode runtime", series.episodeRunTime ? `${series.episodeRunTime} min` : "—"],
  ];
  return (
    <div className="space-y-10">
        <section>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Synopsis</h2>
          <p className="mt-3 max-w-3xl text-[17px] leading-relaxed text-foreground/85">{series.overview || "No synopsis available."}</p>
        </section>
        <section>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Details</h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            {details.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-1 text-sm">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
    </div>
  );
}


/**
 * Streaming platforms for your region as bare logos beside the rating. The
 * name shows on hover, keyboard focus or tap.
 */
function WatchLogos({ series }: { series: Series }) {
  const [open, setOpen] = useState<number | null>(null);
  const providers = distinctPlatforms(series.watchProviders ?? []);
  useEffect(() => {
    if (open === null) return;
    const close = () => setOpen(null);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  if (providers.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Where to watch">
      {providers.map((p) => (
        <li key={p.id} className="relative">
          <button
            type="button"
            aria-label={p.name}
            onMouseEnter={() => setOpen(p.id)}
            onMouseLeave={() => setOpen((o) => (o === p.id ? null : o))}
            onFocus={() => setOpen(p.id)}
            onBlur={() => setOpen((o) => (o === p.id ? null : o))}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setOpen((o) => (o === p.id ? null : p.id))}
            className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ProviderLogo path={p.logoPath} name={p.name} size={40} className="rounded-xl" plainTitle />
          </button>
          {open === p.id && (
            <span role="tooltip" className="absolute left-1/2 top-full z-30 mt-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-ink/[0.08] bg-popover px-2.5 py-1 text-xs font-medium shadow-xl">
              {p.name}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
