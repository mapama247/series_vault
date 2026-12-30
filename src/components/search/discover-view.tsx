"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { useApi, useDebounced } from "@/hooks/use-api";
import { useRecommendations } from "@/hooks/use-recommendations";
import { useLibrary } from "@/components/providers/library-provider";
import { DiscoverCard, POSTER_GRID, PosterGridSkeleton } from "@/components/series/series-card";
import { SectionHeader } from "@/components/series/shelf";
import { DemoNotice } from "@/components/home/home-dashboard";
import { Button } from "@/components/ui/button";
import type { SeriesSummary } from "@/lib/types";

type SearchResponse = { source: string; data: { results: SeriesSummary[]; totalPages: number; totalResults: number } };

export function DiscoverView() {
  const router = useRouter();
  const params = useSearchParams();
  const initial = params.get("q") ?? "";
  const [q, setQ] = useState(initial);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState<SeriesSummary[][]>([]);
  const dq = useDebounced(q.trim(), 300);
  const inputRef = useRef<HTMLInputElement>(null);

  const synced = useRef(initial.trim());

  // External navigation (e.g. the top-bar search) updates the field.
  useEffect(() => {
    const p = (params.get("q") ?? "").trim();
    if (p !== synced.current) {
      synced.current = p;
      setQ(p);
    }
  }, [params]);

  // Keep the URL shareable without adding history entries per keystroke.
  useEffect(() => {
    setPage(1);
    setPages([]);
    if (dq === synced.current && dq === (params.get("q") ?? "").trim()) return;
    synced.current = dq;
    router.replace(dq ? `/search?q=${encodeURIComponent(dq)}` : "/search", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq, router]);

  const searchUrl = dq ? `/api/tmdb/search?q=${encodeURIComponent(dq)}&page=${page}` : null;
  const search = useApi<SearchResponse>(searchUrl);
  const recs = useRecommendations();
  const { entries } = useLibrary();
  const titleById = useMemo(() => new Map(entries.map((e) => [e.tmdbId, e.series.title])), [entries]);

  useEffect(() => {
    const data = search.data;
    if (!data || search.dataUrl !== searchUrl) return;
    setPages((prev) => {
      const next = [...prev];
      next[page - 1] = data.data.results;
      return next;
    });
  }, [search.data, search.dataUrl, searchUrl, page]);

  // De-duplicate: TMDB pages can overlap when results shift between requests.
  const results = [...new Map(pages.flat().map((r) => [r.tmdbId, r])).values()];
  const totalPages = search.data?.data.totalPages ?? 1;

  return (
    <div className="mx-auto max-w-[1440px] px-5 pt-6 sm:px-8 lg:pt-4">
      <header className="mb-8">
        <h1 className="font-display text-5xl leading-none tracking-tight">Discover</h1>
        <p className="mt-2 text-sm text-muted-foreground">Add new series to your vault.</p>
        <form
          role="search"
          className="relative mt-6 max-w-2xl"
          onSubmit={(e) => {
            e.preventDefault();
            inputRef.current?.blur();
          }}
        >
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={inputRef}
            data-search-input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title…"
            aria-label="Search series by title"
            className="h-14 w-full rounded-2xl border border-ink/[0.08] bg-card pl-12 pr-12 text-base placeholder:text-muted-foreground/70 hover:border-ink/15 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary/30 focus-visible:ring-offset-0"
          />
          {search.loading && dq ? (
            <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted-foreground hover:bg-ink/10 hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </form>
      </header>

      {dq ? (
        <section aria-live="polite">
          {search.error ? (
            <ErrorBox message={search.error} onRetry={search.retry} />
          ) : results.length === 0 && search.loading ? (
            <PosterGridSkeleton />
          ) : results.length === 0 ? (
            <p className="py-16 text-center text-muted-foreground">No series found for “{dq}”. Try the original title or fewer words.</p>
          ) : (
            <>
              <p className="mb-5 text-sm text-muted-foreground">
                {search.data?.data.totalResults.toLocaleString()} result{search.data?.data.totalResults === 1 ? "" : "s"} for “{dq}”
              </p>
              <div className={POSTER_GRID}>
                {results.map((r, i) => (
                  <DiscoverCard key={r.tmdbId} item={r} priority={i < 6} />
                ))}
              </div>
              {page < totalPages && (
                <div className="mt-10 flex justify-center">
                  <Button variant="secondary" disabled={search.loading} onClick={() => setPage((p) => p + 1)}>
                    {search.loading && <Loader2 className="animate-spin" />} Load more
                  </Button>
                </div>
              )}
            </>
          )}
          {search.data?.source === "demo" && <DemoNotice className="mt-8" />}
        </section>
      ) : (
        <div className="space-y-14">
          <section>
            <SectionHeader
              eyebrow={recs.data && !recs.data.seeded ? "Popular this week · IMDb 8+" : "Based on your best-rated finished series · IMDb 8+"}
              title={recs.data && !recs.data.seeded ? "Trending" : "Recommended for you"}
            />
            {recs.error ? (
              <ErrorBox message={recs.error} onRetry={recs.retry} />
            ) : !recs.data ? (
              <PosterGridSkeleton count={20} />
            ) : recs.data.data.length === 0 ? (
              <p className="py-16 text-center text-muted-foreground">No suggestions with an IMDb rating of 8.0 or higher right now. Search for a title above.</p>
            ) : (
              <div className={POSTER_GRID}>
                {recs.data.data.slice(0, 20).map((r, i) => (
                  <DiscoverCard
                    key={r.tmdbId}
                    item={r}
                    priority={i < 6}
                    because={r.recommendedBy?.map((id) => titleById.get(id)).filter((t): t is string => !!t)}
                  />
                ))}
              </div>
            )}
            {recs.data?.source === "demo" && <DemoNotice className="mt-8" />}
          </section>
        </div>
      )}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-destructive/25 bg-destructive/[0.07] p-5 text-sm sm:flex-row sm:items-center sm:justify-between">
      <span className="text-destructive-foreground/90">{message}</span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
