"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bookmark, Check, CheckCircle2, Compass, Hourglass, LayoutGrid, List, MoreHorizontal, PlayCircle, Search, Trash2 } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LibraryCard, POSTER_GRID, PosterGridSkeleton } from "@/components/series/series-card";
import { Poster } from "@/components/series/poster";
import { StatusBadge, STATUS_DOT } from "@/components/series/status-badge";
import { ConfirmRemoveDialog } from "@/components/series/confirm-remove-dialog";
import { nextUnwatched, progressPercent, totalEpisodes, watchedCount } from "@/lib/library/progress";
import { SERIES_STATUSES, SORT_KEYS, SORT_LABELS, STATUS_LABELS, type LibraryEntry, type SeriesLiveInfo, type SeriesStatus, type SortKey } from "@/lib/types";
import { cn, episodeCode, yearOf } from "@/lib/utils";
import { AiringEmoji, ImdbScore, ProviderLogos, SourceMark } from "@/components/series/live-info";
import { useLiveInfo } from "@/hooks/use-live-info";
import { LibraryFilters, applyLibraryFilters, useLibraryFilters } from "./library-filters";

type LibrarySort = SortKey;
const SORTS = SORT_KEYS.map((value) => ({ value, label: SORT_LABELS[value] }));

type ViewMode = "grid" | "list";
const VIEWS: ViewMode[] = ["grid", "list"];
const VIEW_LABELS: Record<ViewMode, string> = {
  grid: "Grid view",
  list: "List view",
};

const TABS: { href: string; label: string; status: SeriesStatus | "all" }[] = [
  { href: "/library", label: "All", status: "all" },
  { href: "/pending", label: "Pending", status: "planned" },
  { href: "/watching", label: "Watching", status: "watching" },
  { href: "/caught-up", label: "Caught up", status: "caught_up" },
  { href: "/completed", label: "Completed", status: "completed" },
  { href: "/library?status=dropped", label: "Dropped", status: "dropped" },
];

const EMPTY: Record<SeriesStatus | "all", { icon: typeof Compass; title: string; body: string }> = {
  all: {
    icon: Compass,
    title: "Your vault is empty",
    body: "Search the catalogue and add the series you are watching, have finished or want to start.",
  },
  planned: {
    icon: Bookmark,
    title: "Nothing pending",
    body: "Save series you want to watch later and they will wait for you here.",
  },
  watching: {
    icon: PlayCircle,
    title: "Not watching anything",
    body: "Start a series from Pending, or mark its first episode as watched.",
  },
  caught_up: {
    icon: Hourglass,
    title: "Not caught up on anything",
    body: "Series that are still running move here automatically once you have seen every aired episode.",
  },
  completed: {
    icon: CheckCircle2,
    title: "No completed series yet",
    body: "Series that have ended move here automatically once you have seen every episode.",
  },
  dropped: {
    icon: Trash2,
    title: "Nothing dropped",
    body: "Series you gave up on will be kept here, with your progress intact.",
  },
};

/**
 * The Library page: "/library?status=dropped" shows one list. The status comes
 * from the address, so every link (tabs, sidebar, back button) keeps it in step.
 */
export function LibraryPageView({ title }: { title: string }) {
  return (
    <Suspense fallback={<LibraryView title={title} />}>
      <LibraryFromQuery title={title} />
    </Suspense>
  );
}

function LibraryFromQuery({ title }: { title: string }) {
  const s = useSearchParams().get("status");
  const queryStatus = SERIES_STATUSES.includes(s as SeriesStatus) ? (s as SeriesStatus) : null;
  return <LibraryView title={title} queryStatus={queryStatus} />;
}

export function LibraryView({ status: fixedStatus, title, queryStatus = null }: { status?: SeriesStatus; title: string; queryStatus?: SeriesStatus | null }) {
  const { entries, ready } = useLibrary();
  const { prefs, loaded } = usePreferences();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<LibrarySort>(prefs.defaultSort);
  const [view, setView] = useState<ViewMode>("grid");
  // Each list page remembers its own layout.
  const viewKey = fixedStatus ? `seriesvault:view:${fixedStatus}` : "seriesvault:library-view";

  useEffect(() => {
    if (loaded) setSort(prefs.defaultSort);
  }, [loaded, prefs.defaultSort]);

  useEffect(() => {
    const v = localStorage.getItem(viewKey);
    // The ranked table was removed; the list shows the same details.
    if (v === "table") localStorage.setItem(viewKey, "list");
    if (v === "list" || v === "table") setView("list");
    else if (v === "grid") setView("grid");
  }, [viewKey]);
  const changeView = (v: ViewMode) => {
    setView(v);
    localStorage.setItem(viewKey, v);
  };

  const status = fixedStatus ?? queryStatus ?? "all";
  const shownView = view;

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter(
      (e) =>
        (status === "all" || e.status === status) &&
        (!q ||
          e.series.title.toLowerCase().includes(q) ||
          (e.series.originalTitle ?? "").toLowerCase().includes(q) ||
          e.series.genres.some((g) => g.toLowerCase().includes(q))),
    );
  }, [entries, status, query]);
  // Airing status, platforms and IMDb score, fetched once for the series on screen.
  const live = useLiveInfo(useMemo(() => matching.map((e) => e.tmdbId).sort((a, b) => a - b), [matching]));

  const { filters, update: updateFilters, clear: clearFilters } = useLibraryFilters();
  const canFilterCollections = status === "all";
  const visible = useMemo(() => applyLibraryFilters(matching, live, filters, canFilterCollections), [matching, live, filters, canFilterCollections]);
  const filtering = filters.airing.length > 0 || filters.platforms.length > 0 || (canFilterCollections && filters.collections.length > 0);

  const filtered = useMemo(() => {
    const byTitle = (a: LibraryEntry, b: LibraryEntry) => a.series.title.localeCompare(b.series.title);
    // Highest IMDb first; series without a score go last.
    const imdb = (e: LibraryEntry) => live[e.tmdbId]?.imdbRating ?? -1;
    const cmp: Record<LibrarySort, (a: LibraryEntry, b: LibraryEntry) => number> = {
      imdb: (a, b) => imdb(b) - imdb(a) || byTitle(a, b),
      title: byTitle,
      episodes_desc: (a, b) => totalEpisodes(b.series) - totalEpisodes(a.series) || byTitle(a, b),
      episodes_asc: (a, b) => totalEpisodes(a.series) - totalEpisodes(b.series) || byTitle(a, b),
    };
    return [...visible].sort(cmp[sort]);
  }, [visible, live, sort]);

  const empty = EMPTY[status];

  return (
    <div className="mx-auto max-w-[1440px] px-5 pt-6 sm:px-8 lg:pt-4">
      <header className="mb-3 sm:mb-6">
        {/* "/library?status=dropped" shares this page, so it takes the list's name. */}
        <h1 className="font-display text-5xl leading-none tracking-tight">{fixedStatus || status === "all" ? title : STATUS_LABELS[status]}</h1>
      </header>

      <nav aria-label="Library filters" className="mb-5 grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
        {TABS.map((t) => {
          const active = t.status === status;
          const count = t.status === "all" ? entries.length : entries.filter((e) => e.status === t.status).length;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-1.5 text-[13px] transition-colors sm:shrink-0 sm:justify-start sm:gap-2 sm:px-4 sm:text-sm",
                active ? "border-primary/40 bg-primary/10 text-foreground" : "border-ink/[0.07] text-muted-foreground hover:border-ink/15 hover:text-foreground",
              )}
            >
              {/* shrink-0: in the longest labels flexbox squeezed the dot to nothing. */}
              {t.status !== "all" && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_DOT[t.status])} />}
              {t.label}
              <span className="text-xs tabular-nums opacity-60">{ready ? count : "·"}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your library" className="pl-10" aria-label="Search your library" />
        </div>
        <div className="flex items-center gap-2 sm:ml-auto">
          <Select value={sort} onValueChange={(v) => setSort(v as LibrarySort)}>
            <SelectTrigger className="w-[170px]" aria-label="Sort by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex rounded-full border border-ink/[0.07] p-0.5" role="group" aria-label="View">
            {VIEWS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => changeView(v)}
                aria-pressed={shownView === v}
                aria-label={VIEW_LABELS[v]}
                title={VIEW_LABELS[v]}
                className={cn("grid h-9 w-9 place-items-center rounded-full transition-colors", shownView === v ? "bg-ink/10 text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {v === "grid" ? <LayoutGrid className="h-4 w-4" /> : <List className="h-4 w-4" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {ready && matching.length > 0 && <LibraryFilters entries={matching} live={live} filters={filters} update={updateFilters} clear={clearFilters} showCollections={canFilterCollections} />}

      {!ready ? (
        <PosterGridSkeleton />
      ) : filtered.length === 0 ? (
        filtering && matching.length > 0 ? (
          <div className="flex flex-col items-center rounded-3xl border border-dashed border-ink/[0.08] px-6 py-16 text-center">
            <p className="font-display text-2xl">No series match these filters</p>
            <p className="mt-2 text-sm text-muted-foreground">Try another platform or status, or clear the filters.</p>
            <Button variant="secondary" className="mt-5" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        ) : query ? (
          <EmptyState icon={Search} title="No matches" body={`Nothing in this collection matches “${query}”.`} />
        ) : (
          <EmptyState icon={empty.icon} title={empty.title} body={empty.body} cta />
        )
      ) : shownView === "grid" ? (
        <div className={POSTER_GRID}>
          {filtered.map((e) => (
            <LibraryCard key={e.tmdbId} entry={e} info={live[e.tmdbId]} showStatus={status === "all"} showProgress={status === "watching"} />
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-ink/[0.05] overflow-hidden rounded-2xl border border-ink/[0.06] bg-card">
          {filtered.map((e) => (
            <LibraryRow key={e.tmdbId} entry={e} info={live[e.tmdbId]} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** IMDb score as its own right-hand column: large and easy to scan down the list. */
function ImdbColumn({ info }: { info: SeriesLiveInfo | null | undefined }) {
  return (
    <div className="hidden w-16 shrink-0 flex-col items-center gap-1 sm:flex" title={info?.imdbRating != null ? `IMDb ${info.imdbRating.toFixed(1)}/10` : "No IMDb rating"}>
      <SourceMark source="imdb" />
      {info === undefined ? (
        <span className="h-6 w-8 animate-pulse rounded bg-ink/[0.06]" />
      ) : (
        <span className={cn("font-display text-xl leading-none tabular-nums", info?.imdbRating == null && "text-muted-foreground/60")}>
          {info?.imdbRating != null ? info.imdbRating.toFixed(1) : "–"}
        </span>
      )}
    </div>
  );
}

function LibraryRow({ entry, info }: { entry: LibraryEntry; info: SeriesLiveInfo | null | undefined }) {
  const { watchedFor, setStatus, markNextWatched, removeEntry } = useLibrary();
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const w = watchedFor(entry.tmdbId);
  const s = entry.series;
  const next = nextUnwatched(s, w);
  const total = totalEpisodes(s);
  const router = useRouter();
  const href = `/series/${entry.tmdbId}`;
  // A click anywhere on the row opens the series, except on its own links and
  // buttons. Menus and dialogs render elsewhere in the page (portals), so their
  // clicks fail the contains() check and never navigate.
  const openRow = (e: React.MouseEvent<HTMLLIElement>) => {
    const target = e.target as HTMLElement;
    if (!e.currentTarget.contains(target) || target.closest("a, button, [role=menuitem]")) return;
    if (window.getSelection()?.toString()) return; // selecting text, not clicking
    router.push(href);
  };
  return (
    <li onClick={openRow} className="flex cursor-pointer items-center gap-4 p-3 transition-colors hover:bg-ink/[0.03] sm:p-4">
      {/* On mobile the poster is sized to fill the row's height (2:3, ~126px tall). */}
      <Link href={href} tabIndex={-1} aria-hidden className="w-[84px] shrink-0 sm:w-16">
        <Poster path={s.posterPath} title={s.title} compact sizes="84px" className="rounded-lg" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link href={href} className="truncate font-medium hover:text-foreground">
            {s.title}
          </Link>
          <span className="hidden text-xs text-muted-foreground sm:inline">{yearOf(s.firstAirDate)}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <StatusBadge status={entry.status} className="bg-ink/[0.06] text-foreground/75 backdrop-blur-none" />
          {/* On mobile the rating and airing status get their own row under the list badge. */}
          <div className="flex basis-full items-center gap-3 sm:basis-auto">
            <ImdbScore info={info} className="sm:hidden" />
            <AiringEmoji info={info} />
          </div>
        </div>
        <ProviderLogos info={info} size={20} className="mt-2 sm:hidden" />
        {entry.status === "planned"
          ? // Nothing watched yet, so a progress bar would always be empty.
            total > 0 && <p className="mt-2 text-[13px] tabular-nums text-muted-foreground">{total === 1 ? "1 episode" : `${total} episodes`}</p>
          : total > 0 && (
              <div className="mt-2 flex max-w-xs items-center gap-3">
                <Progress value={progressPercent(s, w)} className="h-1" label={`${s.title} progress`} />
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {watchedCount(s, w)}/{total}
                </span>
              </div>
            )}
      </div>
      <ImdbColumn info={info} />
      <div className="hidden w-[128px] shrink-0 justify-end sm:flex">
        <ProviderLogos info={info} size={28} />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.title}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {next && (
            <DropdownMenuItem onSelect={() => markNextWatched(entry.tmdbId)}>
              <Check /> Mark {episodeCode(next.season, next.episode)} watched
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Move to</DropdownMenuLabel>
          {SERIES_STATUSES.filter((x) => x !== entry.status).map((x) => (
            <DropdownMenuItem key={x} onSelect={() => setStatus(entry.tmdbId, x)}>
              <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[x])} /> {STATUS_LABELS[x]}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConfirmingRemove(true)}>
            <Trash2 className="!text-destructive" /> Remove
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmRemoveDialog title={s.title} open={confirmingRemove} onOpenChange={setConfirmingRemove} onConfirm={() => removeEntry(entry.tmdbId)} />
    </li>
  );
}

export function EmptyState({ icon: Icon, title, body, cta }: { icon: typeof Compass; title: string; body: string; cta?: boolean }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-ink/[0.08] px-6 py-20 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="h-6 w-6" />
      </div>
      <h2 className="mt-5 font-display text-3xl">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{body}</p>
      {cta && (
        <Button className="mt-6" asChild>
          <Link href="/search">
            <Compass /> Discover series
          </Link>
        </Button>
      )}
    </div>
  );
}
