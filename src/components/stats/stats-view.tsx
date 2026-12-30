"use client";

import { useMemo } from "react";
import { BarChart3 } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/library/library-view";
import { computeStats } from "@/lib/library/stats";
import { GenrePie } from "./genre-pie";
import { WatchClock } from "./watch-clock";
import { STATUS_LABELS, type SeriesStatus } from "@/lib/types";

/** Status hues (same as the app-wide status colours), validated for CVD separation in this order on both dark surfaces. */
const STATUS_CHART: Record<SeriesStatus, string> = {
  planned: "#B85C59",
  watching: "#BC9842",
  caught_up: "#4F7BC0",
  completed: "#258661",
  dropped: "#9272B6",
};
export function StatsView() {
  const { entries, snapshot, ready } = useLibrary();
  const stats = useMemo(() => computeStats(entries, snapshot.watched), [entries, snapshot.watched]);

  if (!ready) {
    return (
      <Shell>
        <Skeleton className="mx-auto h-44 w-full max-w-2xl rounded-[28px]" />
        <div className="mt-6 grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="mt-6 h-72" />
      </Shell>
    );
  }

  if (entries.length === 0) {
    return (
      <Shell>
        <EmptyState icon={BarChart3} title="No statistics yet" body="Statistics are calculated only from what you record. Add series and mark episodes to see them here." cta />
      </Shell>
    );
  }

  const totalStatus = stats.byStatus.reduce((s, x) => s + x.count, 0);
  // Largest first, in both the bar and the list; each status keeps its own colour.
  const byStatus = [...stats.byStatus].sort((a, b) => b.count - a.count);

  return (
    <Shell>
      <WatchClock minutes={stats.minutesWatched} />

      <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-3">
        <Kpi label="Episodes watched" value={stats.episodesWatched.toLocaleString()} />
        <Kpi label="Series watched" value={stats.seriesWatched} />
        <Kpi label="Series completed" value={stats.seriesCompleted} />
      </div>

      <div className="mt-3 grid gap-4 sm:mt-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pt-3 sm:pt-5">
            <CardTitle>Library breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={byStatus.map((s) => `${STATUS_LABELS[s.status as SeriesStatus]} ${s.count}`).join(", ")}>
              {byStatus.filter((s) => s.count > 0).map((s) => (
                <div key={s.status} title={`${STATUS_LABELS[s.status as SeriesStatus]}: ${s.count}`} style={{ flexGrow: s.count, background: STATUS_CHART[s.status as SeriesStatus] }} className="first:rounded-l-full last:rounded-r-full" />
              ))}
            </div>
            <ul className="mt-6 space-y-3">
              {byStatus.map((s) => (
                <li key={s.status} className="flex items-center gap-3 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_CHART[s.status as SeriesStatus] }} />
                  <span className="flex-1 text-muted-foreground">{STATUS_LABELS[s.status as SeriesStatus]}</span>
                  <span className="tabular-nums">{s.count}</span>
                  <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{totalStatus ? Math.round((s.count / totalStatus) * 100) : 0}%</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Most-watched genres</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.mainGenres.length === 0 ? <Empty text="Genres appear once you start watching." /> : <GenrePie genres={stats.mainGenres} />}
          </CardContent>
        </Card>

      </div>

    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1440px] px-5 pt-4 sm:px-8 sm:pt-6 lg:pt-4">
      <header className="mb-3 flex items-end justify-between gap-4 sm:mb-8">
        <div>
          <h1 className="font-display text-5xl leading-none tracking-tight">Statistics</h1>
          <p className="mt-2 text-sm text-muted-foreground">Your viewing life, in numbers.</p>
        </div>
      </header>
      {children}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-ink/[0.06] bg-card px-2 py-3 text-center sm:p-5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1.5 font-display text-[clamp(1.75rem,6vw,2.75rem)] sm:mt-2 leading-none tabular-nums">{value}</p>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="flex h-40 items-center justify-center rounded-xl border border-dashed border-ink/[0.07] px-6 text-center text-sm text-muted-foreground">{text}</p>;
}
