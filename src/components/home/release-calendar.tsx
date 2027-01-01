"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeader } from "@/components/series/shelf";
import { fetchJson } from "@/hooks/use-api";
import { useLiveInfo } from "@/hooks/use-live-info";
import type { SeriesStatus, UpcomingRelease } from "@/lib/types";
import { cn, episodeCode } from "@/lib/utils";

/** Lists whose upcoming episodes are worth a reminder. */
const FOLLOWED: SeriesStatus[] = ["watching", "caught_up", "planned"];

/**
 * One colour per series, assigned by first upcoming release and kept while
 * paging. Validated for colour-blind separation on the dark card; three steps
 * sit below 3:1 on the light card, so every dot is also named in the day details.
 */
const SERIES_COLORS = ["#4c87c2", "#b9993e", "#b26191", "#40b399", "#c97152", "#8a78c9", "#7fa64a", "#c4687a"];
const OTHER_COLOR = "var(--genre-other)";
const CHUNK = 40;
const MAX_AHEAD = 12;

/** Episodes of one series on one day, so a full-season drop reads as one line. */
interface DayGroup {
  tmdbId: number;
  title: string;
  season: number;
  first: number;
  last: number;
}

function groupDay(items: UpcomingRelease[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const r of items) {
    const g = groups.find((x) => x.tmdbId === r.tmdbId && x.season === r.season);
    if (g) {
      g.first = Math.min(g.first, r.episode);
      g.last = Math.max(g.last, r.episode);
    } else groups.push({ tmdbId: r.tmdbId, title: r.title, season: r.season, first: r.episode, last: r.episode });
  }
  return groups;
}

const groupCode = (g: DayGroup) => (g.first === g.last ? episodeCode(g.season, g.first) : `${episodeCode(g.season, g.first)}–E${String(g.last).padStart(2, "0")}`);

const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
const dayKey = (y: number, m: number, d: number) => `${monthKey(y, m)}-${String(d).padStart(2, "0")}`;

/** How many months fit: three side by side on wider screens, one on phones. */
function useMonthsShown() {
  const [n, setN] = useState(3);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const set = () => setN(mq.matches ? 3 : 1);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  return n;
}

/**
 * Upcoming episodes of the series you follow, as small month calendars.
 * A dot above a day marks a release; hovering or tapping the day lists them.
 */
export function ReleaseCalendar() {
  const { entries, ready } = useLibrary();
  const ids = useMemo(() => (ready ? entries.filter((e) => FOLLOWED.includes(e.status)).map((e) => e.tmdbId).sort((a, b) => a - b) : []), [entries, ready]);
  const live = useLiveInfo(ids);
  const liveReady = ids.every((id) => live[id] !== undefined);
  // Only series with a next episode, or one aired this month, need their schedule.
  const scheduled = useMemo(() => {
    const monthStart = `${new Date().toISOString().slice(0, 7)}-01`;
    return ids.filter((id) => live[id]?.nextEpisodeToAir || (live[id]?.lastEpisodeToAir?.airDate ?? "") >= monthStart);
  }, [ids, live]);
  const [releases, setReleases] = useState<UpcomingRelease[] | null>(null);

  useEffect(() => {
    if (!ready || !liveReady) return;
    if (scheduled.length === 0) {
      setReleases([]);
      return;
    }
    let cancelled = false;
    const chunks: number[][] = [];
    for (let i = 0; i < scheduled.length; i += CHUNK) chunks.push(scheduled.slice(i, i + CHUNK));
    Promise.all(chunks.map((c) => fetchJson<{ data: UpcomingRelease[] }>(`/api/library/releases?from=${new Date().toISOString().slice(0, 7)}&ids=${c.join(",")}`).then((r) => r.data).catch(() => [])))
      .then((parts) => !cancelled && setReleases(parts.flat().sort((a, b) => a.airDate.localeCompare(b.airDate))))
      .catch(() => !cancelled && setReleases([]));
    return () => {
      cancelled = true;
    };
  }, [ready, liveReady, scheduled]);

  const colors = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of releases ?? []) if (!map.has(r.tmdbId)) map.set(r.tmdbId, SERIES_COLORS[map.size] ?? OTHER_COLOR);
    return map;
  }, [releases]);
  const byDay = useMemo(() => {
    const map = new Map<string, UpcomingRelease[]>();
    for (const r of releases ?? []) map.set(r.airDate, [...(map.get(r.airDate) ?? []), r]);
    return map;
  }, [releases]);

  const shown = useMonthsShown();
  const [offset, setOffset] = useState(0);
  const canPrev = offset > 0;
  const canNext = offset + shown < MAX_AHEAD;
  const prev = () => setOffset((o) => Math.max(0, o - shown));
  const next = () => setOffset((o) => (o + shown < MAX_AHEAD ? o + shown : o));
  // A horizontal swipe on the calendar pages months, like the arrow buttons.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) next();
    else prev();
  };
  const today = new Date();
  const months = Array.from({ length: shown }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() + offset + i, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  if (ready && ids.length === 0) return null;

  const rangeLabel = `${new Date(months[0].y, months[0].m).toLocaleDateString(undefined, { month: "short" })}${shown > 1 ? ` – ${new Date(months[shown - 1].y, months[shown - 1].m).toLocaleDateString(undefined, { month: "short", year: "numeric" })}` : ` ${months[0].y}`}`;

  return (
    <section className="mt-9 sm:mt-14" aria-label="Release calendar">
      <SectionHeader
        eyebrow="Coming up in your series"
        title="Release calendar"
        action={
          <div className="flex items-center gap-1">
            <span className="mr-1 hidden text-sm tabular-nums text-muted-foreground sm:inline">{rangeLabel}</span>
            <Button variant="ghost" size="icon-sm" aria-label="Earlier months" disabled={!canPrev} onClick={prev}>
              <ChevronLeft />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Later months" disabled={!canNext} onClick={next}>
              <ChevronRight />
            </Button>
          </div>
        }
      />
      <div className="touch-pan-y rounded-2xl border border-ink/[0.06] bg-card p-4 sm:p-6" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {releases === null ? (
          <div className="grid gap-8 md:grid-cols-3">
            {months.map((x) => (
              <Skeleton key={monthKey(x.y, x.m)} className="h-[292px]" />
            ))}
          </div>
        ) : (
          <div className="grid gap-8 md:grid-cols-3">
              {months.map((x) => (
                <Month key={monthKey(x.y, x.m)} y={x.y} m={x.m} today={today} byDay={byDay} colors={colors} />
              ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Month({ y, m, today, byDay, colors }: { y: number; m: number; today: Date; byDay: Map<string, UpcomingRelease[]>; colors: Map<number, string> }) {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  // Tapping elsewhere closes the day details.
  useEffect(() => {
    if (open === null) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(null);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const days = new Date(y, m + 1, 0).getDate();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7; // weeks start on Monday
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "narrow" }));
  const isToday = (d: number) => today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;

  return (
    <div ref={ref}>
      <p className="mb-3 text-sm font-semibold capitalize">{new Date(y, m).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
      <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
        {weekdays.map((w, i) => (
          <span key={i} aria-hidden className="pb-1 text-[10px] font-medium uppercase text-muted-foreground/70">
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = i + 1;
          const items = byDay.get(dayKey(y, m, d)) ?? [];
          const groups = groupDay(items);
          const series = [...new Set(groups.map((g) => g.tmdbId))];
          const col = (lead + i) % 7;
          const label = new Date(y, m, d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
          return (
            <div key={d} className="relative flex justify-center">
              {items.length > 0 ? (
                <button
                  type="button"
                  // A tap also fires hover and focus; only a real mouse or the
                  // keyboard opens on those, so one tap toggles via onClick.
                  onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(d)}
                  onPointerLeave={(e) => e.pointerType === "mouse" && setOpen((o) => (o === d ? null : o))}
                  onFocus={(e) => e.currentTarget.matches(":focus-visible") && setOpen(d)}
                  onBlur={() => setOpen((o) => (o === d ? null : o))}
                  onClick={() => setOpen((o) => (o === d ? null : d))}
                  aria-label={`${label}: ${groups.map((g) => `${g.title} ${groupCode(g)}`).join(", ")}`}
                  aria-expanded={open === d}
                  className="flex h-9 w-8 flex-col items-center justify-end gap-0.5 rounded-md font-semibold tabular-nums transition-colors hover:bg-ink/[0.06]"
                >
                  <span aria-hidden className="flex h-1.5 items-center gap-0.5">
                    {series.slice(0, 3).map((id) => (
                      <span key={id} className="h-1.5 w-1.5 rounded-full" style={{ background: colors.get(id) }} />
                    ))}
                  </span>
                  <span className={cn("grid h-6 w-6 place-items-center rounded-full", isToday(d) && "ring-1 ring-primary")}>{d}</span>
                </button>
              ) : (
                <span className={cn("flex h-9 w-8 items-end justify-center text-muted-foreground/70 tabular-nums")}>
                  <span className={cn("grid h-6 w-6 place-items-center rounded-full", isToday(d) && "text-foreground ring-1 ring-primary")}>{d}</span>
                </span>
              )}
              {open === d && items.length > 0 && (
                <div
                  role="tooltip"
                  className={cn(
                    "absolute top-full z-30 mt-1 w-max max-w-64 rounded-xl border border-ink/[0.08] bg-popover p-3 text-left text-xs shadow-xl",
                    col < 2 ? "left-0" : col > 4 ? "right-0" : "left-1/2 -translate-x-1/2",
                  )}
                >
                  <ul className="space-y-1.5">
                    {groups.map((g) => (
                      <li key={`${g.tmdbId}-${g.season}`} className="flex items-start gap-2">
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: colors.get(g.tmdbId) }} />
                        <span className="min-w-0">
                          <span className="font-medium text-foreground">{g.title}</span>{" "}
                          <span className="tabular-nums text-muted-foreground">{groupCode(g)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
        {/* Always six weeks tall, so paging months never changes the card's height. */}
        {Array.from({ length: 42 - lead - days }, (_, i) => (
          <span key={`trail-${i}`} aria-hidden className="h-9" />
        ))}
      </div>
    </div>
  );
}
