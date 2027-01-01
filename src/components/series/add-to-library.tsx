"use client";

import { useState } from "react";
import { Check, ChevronDown, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLibrary } from "@/components/providers/library-provider";
import { usePreferences } from "@/components/providers/preferences-provider";
import { fetchJson } from "@/hooks/use-api";
import { SERIES_STATUSES, STATUS_LABELS, type Series, type SeriesStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { STATUS_DOT } from "./status-badge";
import { ConfirmRemoveDialog } from "./confirm-remove-dialog";

/** Resolve full metadata (seasons, external IDs) before saving a search result. */
export function useAddSeries() {
  const { addSeries } = useLibrary();
  const { prefs } = usePreferences();
  const [pending, setPending] = useState<number | null>(null);
  const add = async (tmdbId: number, status: SeriesStatus = "planned", full?: Series) => {
    setPending(tmdbId);
    try {
      const series = full ?? (await fetchJson<{ data: Series }>(`/api/tmdb/tv/${tmdbId}?region=${prefs.region}`)).data;
      addSeries(series, status);
    } catch (e) {
      toast.error("Could not add series", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setPending(null);
    }
  };
  return { add, pending };
}

/** Primary action: add (default "Pending") or change status when already in the library. */
export function LibraryStatusControl({
  tmdbId,
  series,
  size = "default",
  variant,
  className,
}: {
  tmdbId: number;
  series?: Series;
  size?: ButtonProps["size"];
  variant?: ButtonProps["variant"];
  className?: string;
}) {
  const { getEntry, setStatus, removeEntry, ready } = useLibrary();
  const { add, pending } = useAddSeries();
  const entry = getEntry(tmdbId);
  const busy = pending === tmdbId;
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  if (!entry) {
    return (
      <div className={cn("flex", className)}>
        <Button size={size} variant={variant} disabled={!ready || busy} onClick={() => add(tmdbId, "planned", series)} className="rounded-r-none pr-4">
          {busy ? <Loader2 className="animate-spin" /> : <Plus />}
          Add to Pending
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size={size} variant={variant} disabled={!ready || busy} className="rounded-l-none border-l border-black/20 px-2.5" aria-label="Add with status">
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Add as</DropdownMenuLabel>
            {SERIES_STATUSES.map((s) => (
              <DropdownMenuItem key={s} onSelect={() => add(tmdbId, s, series)}>
                <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[s])} />
                {STATUS_LABELS[s]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size={size} variant="secondary" className={cn("gap-1.5 px-3.5 text-sm sm:gap-2 sm:px-6 sm:text-[15px]", className)}>
            <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[entry.status])} />
            {STATUS_LABELS[entry.status]}
            <ChevronDown className="opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>Change status</DropdownMenuLabel>
          {SERIES_STATUSES.map((s) => (
            <DropdownMenuItem key={s} onSelect={() => setStatus(tmdbId, s)}>
              <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[s])} />
              {STATUS_LABELS[s]}
              {entry.status === s && <Check className="ml-auto !text-primary" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConfirmingRemove(true)}>
            Remove from library
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmRemoveDialog title={entry.series.title} open={confirmingRemove} onOpenChange={setConfirmingRemove} onConfirm={() => removeEntry(tmdbId)} />
    </>
  );
}

/** Compact "+" / check button for poster overlays; "+" asks which list to add to. */
export function QuickAddIcon({ tmdbId, title }: { tmdbId: number; title: string }) {
  const { getEntry, ready } = useLibrary();
  const { add, pending } = useAddSeries();
  const inLibrary = !!getEntry(tmdbId);
  const base = "grid h-9 w-9 place-items-center rounded-full border backdrop-blur-md transition-all";

  if (inLibrary) {
    return (
      <span aria-label={`${title} is in your library`} className={cn(base, "border-primary/50 bg-primary text-primary-foreground")}>
        <Check className="h-4 w-4" />
      </span>
    );
  }

  // The icon sits inside a card link: keep clicks (including ones bubbling
  // from the portalled menu) from navigating to the series page.
  const stop = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={!ready || pending === tmdbId}
          onClick={stop}
          aria-label={`Add ${title} to a list`}
          className={cn(base, "border-white/20 bg-black/55 text-white [@media(hover:hover)]:hover:scale-105 [@media(hover:hover)]:hover:bg-primary [@media(hover:hover)]:hover:text-primary-foreground data-[state=open]:bg-primary data-[state=open]:text-primary-foreground")}
        >
          {pending === tmdbId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={stop}>
        <DropdownMenuLabel>Add to</DropdownMenuLabel>
        {SERIES_STATUSES.map((s) => (
          <DropdownMenuItem key={s} onSelect={() => add(tmdbId, s)}>
            <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[s])} />
            {STATUS_LABELS[s]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
