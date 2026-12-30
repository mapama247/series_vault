"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { STATUS_DOT } from "@/components/series/status-badge";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AIRING_KINDS, airingState, type AiringKind } from "@/components/series/live-info";
import { ProviderLogo } from "@/components/series/poster";
import { SERIES_STATUSES, STATUS_LABELS, type LibraryEntry, type SeriesLiveInfo, type SeriesStatus, type WatchProvider } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface LibraryFilterState {
  airing: AiringKind[];
  /** TMDB provider ids; a series matches if it is on any of them. */
  platforms: number[];
  /** Your lists (Pending, Watching, ...); only used on the All tab. */
  collections: SeriesStatus[];
}

const KEY = "seriesvault:library-filters:v1";

/** Platforms offered by name; everything else is grouped under "Other". TMDB provider ids. */
const MAIN_PLATFORMS: Record<number, string> = {
  8: "Netflix",
  119: "Amazon Prime Video",
  350: "Apple TV",
  1899: "HBO Max",
  149: "Movistar Plus+",
  337: "Disney Plus",
  63: "Filmin",
};
const MAIN_BY_NAME = new Map(Object.entries(MAIN_PLATFORMS).map(([id, n]) => [n.toLowerCase(), Number(id)]));
/** Filter value standing for every platform not listed above. */
export const OTHER_PLATFORMS = -1;
/** The main platform's id for a provider, or null when it belongs under Other. */
const mainId = (p: WatchProvider) => (p.id in MAIN_PLATFORMS ? p.id : MAIN_BY_NAME.get(p.name.trim().toLowerCase()) ?? null);
/** The filter values a series matches: its main platforms, plus Other if it is anywhere else. */
const platformKeys = (providers: WatchProvider[]) => {
  const keys = new Set<number>();
  for (const p of providers) keys.add(mainId(p) ?? OTHER_PLATFORMS);
  return keys;
};
const EMPTY: LibraryFilterState = { airing: [], platforms: [], collections: [] };

/** Filters persist across visits, so "only Netflix and HBO Max" sticks until you clear it. */
export function useLibraryFilters() {
  const [filters, setFilters] = useState<LibraryFilterState>(EMPTY);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const saved = { ...EMPTY, ...(JSON.parse(raw) as Partial<LibraryFilterState>) };
        // Older versions split "upcoming" into three statuses.
        const known = new Set<string>(AIRING_KINDS.map((k) => k.kind));
        const airing = saved.airing.map((k) => (known.has(k) ? k : "upcoming")) as AiringKind[];
        // Platforms saved before they were grouped fall under Other.
        const platforms = saved.platforms.map((id) => (id in MAIN_PLATFORMS || id === OTHER_PLATFORMS ? id : OTHER_PLATFORMS));
        // The old "Hide completed & caught up" switch becomes the matching list selection.
        const old = saved as LibraryFilterState & { hideCompleted?: boolean };
        const collections = old.collections?.length ? old.collections : old.hideCompleted ? SERIES_STATUSES.filter((s) => s !== "completed" && s !== "caught_up") : [];
        delete old.hideCompleted;
        setFilters({ ...old, airing: [...new Set(airing)], platforms: [...new Set(platforms)], collections });
      }
    } catch {
      /* ignore corrupt filters */
    }
  }, []);
  const update = (patch: Partial<LibraryFilterState>) =>
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  return { filters, update, clear: () => update(EMPTY) };
}

/**
 * Apply the filters. Airing status and platform need live TMDB data, so while a
 * series is still loading it is kept out of a filtered list rather than guessed at.
 */
export function applyLibraryFilters(entries: LibraryEntry[], live: Record<number, SeriesLiveInfo | null | undefined>, f: LibraryFilterState, allowCollections: boolean) {
  return entries.filter((e) => {
    if (allowCollections && f.collections.length > 0 && !f.collections.includes(e.status)) return false;
    const info = live[e.tmdbId];
    if (f.airing.length > 0) {
      const kind = info ? airingState(info)?.kind : undefined;
      if (!kind || !f.airing.includes(kind)) return false;
    }
    if (f.platforms.length > 0) {
      const keys = platformKeys(info?.providers ?? []);
      if (!f.platforms.some((id) => keys.has(id))) return false;
    }
    return true;
  });
}

export function LibraryFilters({
  entries,
  live,
  filters,
  update,
  clear,
  showCollections,
}: {
  entries: LibraryEntry[];
  live: Record<number, SeriesLiveInfo | null | undefined>;
  filters: LibraryFilterState;
  update: (patch: Partial<LibraryFilterState>) => void;
  clear: () => void;
  showCollections: boolean;
}) {
  // Each menu counts the series left by the other filters, not its own, so
  // ticking Pending shows how many pending series are on Netflix.
  const forCollections = useMemo(() => applyLibraryFilters(entries, live, { ...filters, collections: [] }, showCollections), [entries, live, filters, showCollections]);
  const forAiring = useMemo(() => applyLibraryFilters(entries, live, { ...filters, airing: [] }, showCollections), [entries, live, filters, showCollections]);
  const forPlatforms = useMemo(() => applyLibraryFilters(entries, live, { ...filters, platforms: [] }, showCollections), [entries, live, filters, showCollections]);

  // The main platforms your series are on, most common first, then Other. The
  // list comes from the whole library so options don't vanish while filtering.
  const platforms = useMemo(() => {
    const counted = new Set(forPlatforms.map((e) => e.tmdbId));
    const byId = new Map<number, { p: WatchProvider | null; n: number }>();
    for (const e of entries) {
      const providers = live[e.tmdbId]?.providers ?? [];
      for (const id of platformKeys(providers)) {
        const p = id === OTHER_PLATFORMS ? null : providers.find((x) => mainId(x) === id) ?? null;
        byId.set(id, { p: byId.get(id)?.p ?? p, n: (byId.get(id)?.n ?? 0) + (counted.has(e.tmdbId) ? 1 : 0) });
      }
    }
    return [...byId.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => Number(a.id === OTHER_PLATFORMS) - Number(b.id === OTHER_PLATFORMS) || b.n - a.n);
  }, [entries, live, forPlatforms]);
  const airingCounts = useMemo(() => {
    const counts = new Map<AiringKind, number>();
    for (const e of forAiring) {
      const info = live[e.tmdbId];
      const k = info ? airingState(info)?.kind : undefined;
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return counts;
  }, [forAiring, live]);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const active = filters.airing.length + filters.platforms.length + (showCollections ? filters.collections.length : 0);
  const collectionCounts = useMemo(() => {
    const counts = new Map<SeriesStatus, number>();
    for (const e of forCollections) counts.set(e.status, (counts.get(e.status) ?? 0) + 1);
    return counts;
  }, [forCollections]);
  const shownPlatforms = platforms.filter((x) => x.p && filters.platforms.includes(x.id));

  return (
    <div className="mb-6 flex flex-wrap items-center gap-1.5 sm:gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className={cn("rounded-full px-3 sm:px-3.5", filters.airing.length > 0 && "border-primary/40 bg-primary/10")}>
            Status
            {filters.airing.length > 0 && <span className="tabular-nums">· {filters.airing.length}</span>}
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Show series that are</DropdownMenuLabel>
          {AIRING_KINDS.map((k) => (
            <DropdownMenuCheckboxItem key={k.kind} checked={filters.airing.includes(k.kind)} onCheckedChange={() => update({ airing: toggle(filters.airing, k.kind) })}>
              <span aria-hidden>{k.emoji}</span>
              <span className="flex-1">{k.label}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{airingCounts.get(k.kind) ?? 0}</span>
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className={cn("rounded-full px-3 sm:px-3.5", filters.platforms.length > 0 && "border-primary/40 bg-primary/10")}>
            {shownPlatforms.length > 0 ? (
              <span className="flex items-center -space-x-1">
                {shownPlatforms.slice(0, 4).map(({ id, p }) => (
                  <ProviderLogo key={id} path={p!.logoPath} name={p!.name} size={18} className="rounded-[5px] ring-2 ring-background" />
                ))}
                {filters.platforms.includes(OTHER_PLATFORMS) && <span className="pl-2">Other</span>}
              </span>
            ) : filters.platforms.includes(OTHER_PLATFORMS) ? (
              "Other platforms"
            ) : (
              "Platform"
            )}
            {filters.platforms.length > 4 && <span className="tabular-nums">+{filters.platforms.length - 4}</span>}
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-[60vh] w-64 overflow-y-auto">
          <DropdownMenuLabel>Available on any of</DropdownMenuLabel>
          {platforms.length === 0 ? (
            <p className="px-2.5 py-2 text-sm text-muted-foreground">Loading platforms…</p>
          ) : (
            platforms.map(({ id, p, n }) => (
              <DropdownMenuCheckboxItem key={id} checked={filters.platforms.includes(id)} onCheckedChange={() => update({ platforms: toggle(filters.platforms, id) })}>
                {p ? (
                  <ProviderLogo path={p.logoPath} name={MAIN_PLATFORMS[id] ?? p.name} size={20} className="rounded-[5px]" />
                ) : (
                  <span aria-hidden className="grid h-5 w-5 place-items-center rounded-[5px] bg-ink/10 text-[11px] text-muted-foreground">…</span>
                )}
                <span className="flex-1 truncate">{p ? MAIN_PLATFORMS[id] ?? p.name : "Other"}</span>
                <span className="text-xs tabular-nums text-muted-foreground">{n}</span>
              </DropdownMenuCheckboxItem>
            ))
          )}
          {filters.platforms.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => update({ platforms: [] })} className="text-muted-foreground">
                <X /> Clear platforms
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {showCollections && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className={cn("rounded-full px-3 sm:px-3.5", filters.collections.length > 0 && "border-primary/40 bg-primary/10")}>
              Collection
              {filters.collections.length > 0 && <span className="tabular-nums">· {filters.collections.length}</span>}
              <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel>Show series in</DropdownMenuLabel>
            {SERIES_STATUSES.map((s) => (
              <DropdownMenuCheckboxItem key={s} checked={filters.collections.includes(s)} onCheckedChange={() => update({ collections: toggle(filters.collections, s) })}>
                <span aria-hidden className={cn("h-2 w-2 rounded-full", STATUS_DOT[s])} />
                <span className="flex-1">{STATUS_LABELS[s]}</span>
                <span className="text-xs tabular-nums text-muted-foreground">{collectionCounts.get(s) ?? 0}</span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {active > 0 && (
        <Button variant="ghost" size="sm" className="rounded-full text-muted-foreground" onClick={clear}>
          <X className="h-3.5 w-3.5" /> Clear filters
        </Button>
      )}
    </div>
  );
}
