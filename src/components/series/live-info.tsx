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

function dayLabel(day: Date, today: Date): string {
  const sameYear = day.getFullYear() === today.getFullYear();
  return day.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

function untilLabel(day: Date, today: Date): string | null {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((day.getTime() - start.getTime()) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 14) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  return null;
}

type AiringSeries = Pick<Series, "tmdbStatus" | "nextEpisodeToAir" | "lastEpisodeToAir" | "lastAirDate" | "seasons" | "totalSeasons">;

/**
 * Where the series stands, in plain words, from TMDB data only: ended or
 * cancelled, or the next release when one is scheduled. Null when TMDB's
 * status is unknown, so nothing is guessed.
 */
export function airingSummary(s: AiringSeries, today = new Date()): { emoji: string; text: string } | null {
  const seasons = regularSeasons(s).length || s.totalSeasons;
  const next = s.nextEpisodeToAir;
  const day = next?.airDate ? localDay(next.airDate) : null;
  const upcoming = () => {
    if (!next) return null;
    const until = day ? untilLabel(day, today) : null;
    const when = day ? `${dayLabel(day, today)}${until ? ` · ${until}` : ""}` : null;
    if (next.episode === 1) return { emoji: "⏳", text: when ? `Season ${next.season} premieres ${when}` : `Season ${next.season} announced · no release date yet` };
    return { emoji: "📡", text: when ? `${episodeCode(next.season, next.episode)} airs ${when}` : `${episodeCode(next.season, next.episode)} is next · no release date yet` };
  };
  switch (s.tmdbStatus) {
    case "Ended": {
      const year = s.lastAirDate?.slice(0, 4);
      return { emoji: "🏁", text: year ? `Ended in ${year}` : "Ended" };
    }
    case "Canceled":
      return { emoji: "🚫", text: `Cancelled after season ${s.lastEpisodeToAir?.season ?? seasons}` };
    case "Returning Series":
      return upcoming() ?? { emoji: "⏳", text: `Season ${seasons + 1} expected · no release date yet` };
    case "In Production":
    case "Planned":
    case "Pilot":
      return upcoming() ?? { emoji: "⏳", text: "In production · no release date yet" };
    default:
      return null;
  }
}

/** The airing summary as a pill, sized to sit next to the library button. */
export function AiringNote({ series, className }: { series: AiringSeries; className?: string }) {
  const state = airingSummary(series);
  if (!state) return null;
  return (
    <p className={cn("inline-flex h-12 items-center gap-2.5 rounded-full border border-ink/15 bg-ink/10 px-5 text-[15px] font-medium backdrop-blur-md", className)}>
      <span aria-hidden>{state.emoji}</span>
      {state.text}
    </p>
  );
}
