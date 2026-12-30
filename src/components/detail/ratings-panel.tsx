"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApi } from "@/hooks/use-api";
import type { ProviderResult } from "@/lib/ratings/types";
import type { ManualRating, RatingProviderId, Series } from "@/lib/types";
import { cn, compactNumber, formatDateTime } from "@/lib/utils";

interface Slot {
  provider: RatingProviderId;
  scoreType: string;
  label: string;
  scale: 10 | 100;
  votes: boolean;
}

/** One headline score per provider. */
const PROVIDERS: { id: RatingProviderId; name: string; slot: Slot }[] = [
  { id: "imdb", name: "IMDb", slot: { provider: "imdb", scoreType: "user_rating", label: "User rating", scale: 10, votes: true } },
];

const BRAND: Record<RatingProviderId, string> = {
  imdb: "bg-[#F5C518] text-black",
};
const MONO: Record<RatingProviderId, string> = { imdb: "IMDb" };
const SHORT: Record<RatingProviderId, string> = { imdb: "IMDb" };

/**
 * The IMDb score. Real values only: a
 * missing score reads "Not avail." (short, to clear the edit button) and, for library series, can be entered
 * by hand. Source and retrieval time are in each score's tooltip.
 */
export function RatingsStrip({ series, className }: { series: Series; className?: string }) {
  const { getEntry, snapshot } = useLibrary();
  const entry = getEntry(series.tmdbId);
  const url = `/api/ratings?tmdbId=${series.tmdbId}${series.imdbId ? `&imdbId=${series.imdbId}` : ""}`;
  const { data, loading, error, retry } = useApi<{ providers: ProviderResult[] }>(url);
  const [editing, setEditing] = useState<Slot | null>(null);

  const manual = snapshot.manualRatings.filter((m) => m.tmdbId === series.tmdbId);
  const visible = PROVIDERS;

  return (
    <div className={className}>
      <ul className="grid max-w-[220px] grid-cols-1 gap-2 sm:gap-3">
        {visible.map(({ id, name, slot }) => {
          const result = data?.providers.find((r) => r.provider === id);
          const live = result?.values.find((v) => v.scoreType === slot.scoreType);
          const m = manual.find((x) => x.provider === id && x.scoreType === slot.scoreType);
          const value = live ?? m ?? null;
          const isManual = !live && !!m;
          const score = value ? (slot.scale === 100 ? `${Math.round(value.score)}%` : value.score.toFixed(1)) : null;
          const tooltip = value
            ? `${name} ${slot.label.toLowerCase()} · ${isManual ? "entered manually" : value.source} · updated ${formatDateTime(value.lastUpdated)}`
            : result?.message ?? `${name}: not available`;
          const href = live?.sourceUrl ?? result?.homepage ?? null;
          const Body = (
            <>
              <span className={cn("grid h-8 min-w-8 shrink-0 place-items-center rounded-md px-1 text-[10px] font-black tracking-tight sm:h-9 sm:min-w-9 sm:text-[11px]", BRAND[id])}>{MONO[id]}</span>
              <span className="min-w-0">
                {loading && !data ? (
                  <Skeleton className="h-6 w-12" />
                ) : score ? (
                  <span className="flex items-baseline gap-1">
                    <span className="font-display text-xl leading-none tabular-nums sm:text-2xl">{score}</span>
                    {slot.scale === 10 && <span className="text-[11px] text-muted-foreground">/10</span>}
                  </span>
                ) : (
                  <span className="block pr-6 text-sm font-medium leading-tight text-muted-foreground">Not avail.</span>
                )}
                <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                  {value?.voteCount != null ? `${compactNumber(value.voteCount)} votes` : isManual ? "Entered manually" : SHORT[id]}
                </span>
              </span>
            </>
          );
          return (
            <li key={id} title={tooltip} className="group relative flex min-w-0 items-center gap-2.5 rounded-2xl border border-ink/10 bg-card/60 p-2.5 backdrop-blur-md sm:gap-3 sm:p-3">
              {href && value ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-2.5 sm:gap-3" aria-label={`${name} ${slot.label}: ${score}`}>
                  {Body}
                </a>
              ) : (
                Body
              )}
              {entry && !loading && !live && (
                <button
                  type="button"
                  onClick={() => setEditing(slot)}
                  aria-label={`${m ? "Edit" : "Enter"} ${name} score manually`}
                  className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full text-muted-foreground hover:bg-ink/10 hover:text-foreground"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="mt-2 text-xs text-destructive">
          Ratings could not be loaded.{" "}
          <button className="underline" onClick={retry}>
            Retry
          </button>
        </p>
      )}
      {editing && entry && (
        <ManualRatingDialog
          slot={editing}
          tmdbId={series.tmdbId}
          existing={manual.find((x) => x.provider === editing.provider && x.scoreType === editing.scoreType)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ManualRatingDialog({ slot, tmdbId, existing, onClose }: { slot: Slot; tmdbId: number; existing?: ManualRating; onClose: () => void }) {
  const { setManualRating, removeManualRating } = useLibrary();
  const [score, setScore] = useState(existing ? String(existing.score) : "");
  const [votes, setVotes] = useState(existing?.voteCount != null ? String(existing.voteCount) : "");
  const [source, setSource] = useState(existing?.source && existing.source !== "Entered manually" ? existing.source : "");
  const max = slot.scale;
  const n = Number(score.replace(",", "."));
  const valid = score.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= max;
  const name = PROVIDERS.find((p) => p.id === slot.provider)?.name;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {name} · {slot.label}
          </DialogTitle>
          <DialogDescription>Enter the score exactly as published by {name}. It will be labelled as manually entered, with today&apos;s date.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            setManualRating({
              tmdbId,
              provider: slot.provider,
              scoreType: slot.scoreType,
              score: Math.round(n * 10) / 10,
              scale: slot.scale,
              voteCount: slot.votes && votes ? Math.max(0, Math.round(Number(votes.replace(/[.,\s]/g, "")))) || null : null,
              source: source.trim() ? `Manual · ${source.trim()}` : "Entered manually",
            });
            onClose();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="score">Score (0–{max})</Label>
            <Input id="score" inputMode="decimal" autoFocus value={score} onChange={(e) => setScore(e.target.value)} placeholder={max === 100 ? "e.g. 92" : "e.g. 8.4"} aria-invalid={!valid && score !== ""} />
            {!valid && score !== "" && <p className="text-xs text-destructive">Enter a number between 0 and {max}.</p>}
          </div>
          {slot.votes && (
            <div className="grid gap-2">
              <Label htmlFor="votes">Votes (optional)</Label>
              <Input id="votes" inputMode="numeric" value={votes} onChange={(e) => setVotes(e.target.value)} placeholder="e.g. 125000" />
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="src">Where you read it (optional)</Label>
            <Input id="src" value={source} onChange={(e) => setSource(e.target.value)} placeholder={`${name} website`} maxLength={80} />
          </div>
          <DialogFooter className="sm:justify-between">
            {existing ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => {
                  removeManualRating(tmdbId, slot.provider, slot.scoreType);
                  onClose();
                }}
              >
                <Trash2 /> Remove
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={!valid}>
              Save rating
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
