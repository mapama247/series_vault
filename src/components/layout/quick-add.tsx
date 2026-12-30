"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Poster } from "@/components/series/poster";
import { useAddSeries } from "@/components/series/add-to-library";
import { StatusBadge } from "@/components/series/status-badge";
import { useLibrary } from "@/components/providers/library-provider";
import { useApi, useDebounced } from "@/hooks/use-api";
import type { SeriesStatus, SeriesSummary } from "@/lib/types";
import { cn, yearOf } from "@/lib/utils";

const QuickAddContext = createContext<{ open: () => void }>({ open: () => {} });
export const useQuickAdd = () => useContext(QuickAddContext);

/** Left to right: Pending (red), Watching (yellow), Completed (green). */
const QUICK_ADD_BUTTONS: { status: SeriesStatus; label: string; className: string }[] = [
  { status: "planned", label: "Pending", className: "bg-status-planned text-[#101114] hover:brightness-110" },
  { status: "watching", label: "Watching", className: "bg-status-watching text-[#101114] hover:brightness-110" },
  { status: "completed", label: "Completed", className: "bg-status-completed text-[#101114] hover:brightness-110" },
];

export function QuickAddProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  return (
    <QuickAddContext.Provider value={{ open }}>
      {children}
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          {isOpen && <QuickAddBody onNavigate={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </QuickAddContext.Provider>
  );
}

function QuickAddBody({ onNavigate }: { onNavigate: () => void }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim(), 250);
  const { data, loading, error, retry } = useApi<{ data: { results: SeriesSummary[] }; source: string }>(dq ? `/api/tmdb/search?q=${encodeURIComponent(dq)}` : null);
  const { getEntry } = useLibrary();
  const { add, pending } = useAddSeries();
  const results = data?.data.results.slice(0, 8) ?? [];

  return (
    <>
      <DialogHeader>
        <DialogTitle>Quick add</DialogTitle>
        <DialogDescription>Find a series and add it to Pending, Watching or Completed.</DialogDescription>
      </DialogHeader>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, e.g. The Wire" className="h-12 pl-10 text-base" aria-label="Search series" />
      </div>
      <div className="min-h-[120px] space-y-1" aria-live="polite">
        {!dq && <p className="py-8 text-center text-sm text-muted-foreground">Start typing to search the catalogue.</p>}
        {dq && loading && results.length === 0 &&
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 p-2">
              <Skeleton className="h-[72px] w-12" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        {error && (
          <div className="py-8 text-center text-sm">
            <p className="text-destructive">{error}</p>
            <button type="button" onClick={retry} className="mt-2 text-primary underline-offset-4 hover:underline">
              Try again
            </button>
          </div>
        )}
        {dq && !loading && !error && results.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No series found for “{dq}”.</p>}
        {results.map((r) => {
          const entry = getEntry(r.tmdbId);
          return (
            <div key={r.tmdbId} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl p-2 transition-colors hover:bg-ink/[0.03]">
              <Link href={`/series/${r.tmdbId}`} onClick={onNavigate} className="w-12 shrink-0">
                <Poster path={r.posterPath} title={r.title} compact sizes="48px" className="rounded-md" />
              </Link>
              <Link href={`/series/${r.tmdbId}`} onClick={onNavigate} className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.title}</p>
                {yearOf(r.firstAirDate) && <p className="truncate text-xs text-muted-foreground">{yearOf(r.firstAirDate)}</p>}
                {r.genres.length > 0 && <p className="truncate text-xs text-muted-foreground/80">{r.genres.slice(0, 2).join(", ")}</p>}
              </Link>
              {entry ? (
                <StatusBadge status={entry.status} />
              ) : (
                <div className="flex w-full shrink-0 justify-end gap-1.5 sm:w-auto">
                  {pending === r.tmdbId ? (
                    <Loader2 className="m-2 h-4 w-4 animate-spin text-muted-foreground" />
                  ) : (
                    QUICK_ADD_BUTTONS.map((b) => (
                      <Button key={b.status} size="sm" className={cn("h-8 px-3 text-xs shadow-none", b.className)} onClick={() => add(r.tmdbId, b.status)}>
                        {b.label}
                      </Button>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {data?.source === "demo" && (
        <p className="text-[11px] text-muted-foreground">Demo catalogue — add a TMDB key to search every series.</p>
      )}
    </>
  );
}
