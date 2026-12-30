"use client";

import { ProviderLogo } from "@/components/series/poster";
import { regularSeasons } from "@/lib/library/progress";
import type { Series, SeriesLiveInfo } from "@/lib/types";
import { cn, episodeCode, formatDate } from "@/lib/utils";

export type AiringKind = "ended" | "cancelled" | "airing" | "upcoming";

/** Filter options, in the order they appear in the library's Status menu. */
export const AIRING_KINDS: { kind: AiringKind; emoji: string; label: string }[] = [
  { kind: "ended", emoji: "🏁", label: "Ended" },
  { kind: "cancelled", emoji: "🚫", label: "Cancelled" },
  { kind: "airing", emoji: "📡", label: "Airing now" },
  { kind: "upcoming", emoji: "⏳", label: "New season coming" },
];

interface AiringState {
  kind: AiringKind;
  emoji: string;
  label: string;
}

/** Turn TMDB's production status and schedule into one short, honest state. */
export function airingState(info: Pick<SeriesLiveInfo, "tmdbStatus" | "nextEpisodeToAir">): AiringState | null {
  const next = info.nextEpisodeToAir;
  const when = next?.airDate ? formatDate(next.airDate) : null;
  switch (info.tmdbStatus) {
    case "Ended":
      return { kind: "ended", emoji: "🏁", label: "Ended" };
    case "Canceled":
      return { kind: "cancelled", emoji: "🚫", label: "Cancelled" };
    case "Returning Series":
      if (next && next.episode === 1) return { kind: "upcoming", emoji: "⏳", label: when ? `Season ${next.season} premieres ${when}` : `Season ${next.season} announced` };
      if (next) return { kind: "airing", emoji: "📡", label: when ? `Airing now · next episode ${when}` : "Airing now" };
      return { kind: "upcoming", emoji: "⏳", label: "Waiting for a new season" };
    case "In Production":
    case "Planned":
    case "Pilot":
      return { kind: "upcoming", emoji: "⏳", label: when ? `In production · premieres ${when}` : "In production" };
    default:
      return null;
  }
}

/** Airing state as a single emoji; the full wording is in the tooltip and for screen readers. */
export function AiringEmoji({ info, className }: { info: SeriesLiveInfo | null | undefined; className?: string }) {
  const state = info ? airingState(info) : null;
  if (!state) return null;
  return (
    <span role="img" aria-label={state.label} title={state.label} className={cn("cursor-default select-none text-sm leading-none", className)}>
      {state.emoji}
    </span>
  );
}

/** Streaming platform logos only; names show on hover. */
export function ProviderLogos({ info, max = 4, size = 22, className }: { info: SeriesLiveInfo | null | undefined; max?: number; size?: number; className?: string }) {
  const providers = info?.providers ?? [];
  if (providers.length === 0) return null;
  const shown = providers.slice(0, max);
  const rest = providers.slice(max);
  return (
    <span className={cn("inline-flex items-center gap-1", className)} aria-label={`Watch on ${providers.map((p) => p.name).join(", ")}`}>
      {shown.map((p) => (
        <ProviderLogo key={p.id} path={p.logoPath} name={p.name} size={size} className="rounded-md" />
      ))}
      {rest.length > 0 && (
        <span title={rest.map((p) => p.name).join(", ")} className="text-[11px] tabular-nums text-muted-foreground">
          +{rest.length}
        </span>
      )}
    </span>
  );
}

/** IMDb score in IMDb yellow; nothing when IMDb has no rating. */
export function ImdbScore({ info, className }: { info: SeriesLiveInfo | null | undefined; className?: string }) {
  if (info?.imdbRating == null) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs tabular-nums", className)} title={`IMDb ${info.imdbRating.toFixed(1)}/10`}>
      <span className="rounded-[3px] bg-[#F5C518] px-1 text-[9px] font-black leading-[14px] text-black">IMDb</span>
      <span className="font-semibold text-foreground">{info.imdbRating.toFixed(1)}</span>
    </span>
  );
}

const SOURCE_MARK: Record<"imdb", { text: string; className: string; name: string }> = {
  imdb: { text: "IMDb", className: "bg-[#F5C518] text-black", name: "IMDb" },
};

/** Compact brand mark for a rating source, used where a full name would not fit. */
export function SourceMark({ source, className }: { source: keyof typeof SOURCE_MARK; className?: string }) {
  const m = SOURCE_MARK[source];
  return (
    <span role="img" aria-label={m.name} title={m.name} className={cn("inline-grid h-5 min-w-5 place-items-center rounded px-1 text-[10px] font-black leading-none tracking-tight", m.className, className)}>
      {m.text}
    </span>
  );
}

/** TMDB air dates are plain calendar dates; read them as local days, not UTC midnight. */
function localDay(date: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** "7 Jan 2027": always with the year, never as an ambiguous 07-01. */
function dayLabel(day: Date): string {
  return day.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

type AiringSeries = Pick<Series, "tmdbStatus" | "nextEpisodeToAir" | "lastEpisodeToAir" | "lastAirDate" | "seasons" | "totalSeasons">;

/**
 * Where the series stands, from TMDB data only: what is happening (`title`)
 * and, for anything still to come, when (`detail`). Null when TMDB's status
 * is unknown, so nothing is guessed.
 */
export function airingSummary(s: AiringSeries): { emoji: string; title: string; detail?: string } | null {
  const seasons = regularSeasons(s).length || s.totalSeasons;
  const next = s.nextEpisodeToAir;
  const day = next?.airDate ? localDay(next.airDate) : null;
  const when = day ? dayLabel(day) : "No date yet";
  const seasonCode = (n: number) => `S${String(n).padStart(2, "0")}`;
  const upcoming = () => {
    if (!next) return null;
    if (next.episode === 1) return { emoji: "⏳", title: `${seasonCode(next.season)} premieres`, detail: when };
    return { emoji: "📡", title: day ? `${episodeCode(next.season, next.episode)} airs` : `${episodeCode(next.season, next.episode)} next`, detail: when };
  };
  const year = s.lastAirDate?.slice(0, 4);
  switch (s.tmdbStatus) {
    case "Ended":
      return { emoji: "🏁", title: year ? `Ended in ${year}` : "Ended" };
    case "Canceled":
      return { emoji: "🚫", title: year ? `Cancelled in ${year}` : "Cancelled" };
    case "Returning Series":
      return upcoming() ?? { emoji: "⏳", title: `${seasonCode(seasons + 1)} expected`, detail: "No date yet" };
    case "In Production":
    case "Planned":
    case "Pilot":
      return upcoming() ?? { emoji: "⏳", title: "In production", detail: "No date yet" };
    default:
      return null;
  }
}

/** The airing summary as a pill, sized to sit next to the library button. */
export function AiringNote({ series, className }: { series: AiringSeries; className?: string }) {
  const state = airingSummary(series);
  if (!state) return null;
  return (
    <p
      aria-label={state.detail ? `${state.title}, ${state.detail}` : state.title}
      className={cn("inline-flex h-12 items-center gap-2 rounded-full border border-ink/15 bg-ink/10 px-3.5 font-medium backdrop-blur-md sm:gap-2.5 sm:px-5", className)}
    >
      <span aria-hidden>{state.emoji}</span>
      {state.detail ? (
        <span aria-hidden className="flex flex-col whitespace-nowrap text-[13px] leading-tight">
          <span>{state.title}</span>
          <span className="font-normal text-muted-foreground">{state.detail}</span>
        </span>
      ) : (
        <span className="whitespace-nowrap text-[13px] sm:text-[15px]">{state.title}</span>
      )}
    </p>
  );
}
