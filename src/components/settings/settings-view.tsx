"use client";

import { useRef, useState } from "react";
import { CheckCircle2, CircleDashed, Download, FileJson, Loader2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useLibrary } from "@/components/providers/library-provider";
import { CalendarFeedCard } from "@/components/settings/calendar-feed-card";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApi, fetchJson } from "@/hooks/use-api";
import { entryFromCsvRow, isSnapshot, mergeSnapshots, parseCsv, toCsv } from "@/lib/library/csv";
import { SORT_KEYS, SORT_LABELS, type LibrarySnapshot, type RatingProviderId, type Series, type SortKey } from "@/lib/types";
import { cn } from "@/lib/utils";

const REGIONS = ["US", "GB", "ES", "FR", "DE", "IT", "CA", "AU", "MX", "AR", "BR", "NL", "SE", "JP"];

interface Status {
  tmdb: boolean;
  supabase: boolean;
  supabaseServiceRole: boolean;
  omdb: boolean;
  vercel: boolean;
  ratings: { id: RatingProviderId; name: string; configured: boolean; via: string }[];
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SettingsView() {
  const { prefs, setPrefs } = usePreferences();
  const router = useRouter();
  // Close goes back to wherever Settings was opened from; a direct visit goes home.
  const close = () => (window.history.length > 1 ? router.back() : router.push("/"));
  const { snapshot, entries, replaceAll, mode } = useLibrary();
  const status = useApi<Status>("/api/status");
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const stamp = new Date().toISOString().slice(0, 10);

  const onImport = async (file: File) => {
    try {
      const text = await file.text();
      let incoming: LibrarySnapshot;
      if (file.name.endsWith(".json")) {
        const parsed = JSON.parse(text);
        if (!isSnapshot(parsed)) throw new Error("This file is not a SeriesVault backup.");
        incoming = parsed;
      } else {
        const rows = parseCsv(text).filter((r) => /^\d+$/.test(r.tmdb_id ?? ""));
        if (rows.length === 0) throw new Error("No rows with a tmdb_id column were found.");
        incoming = { version: 1, entries: [], watched: {}, manualRatings: [] };
        let failed = 0;
        for (let i = 0; i < rows.length; i++) {
          setImporting(`Fetching metadata ${i + 1} / ${rows.length}`);
          try {
            const { data } = await fetchJson<{ data: Series }>(`/api/tmdb/tv/${rows[i].tmdb_id}`);
            const { entry, watched } = entryFromCsvRow(rows[i], data);
            incoming.entries.push(entry);
            incoming.watched[entry.tmdbId] = watched;
          } catch {
            failed++;
          }
        }
        if (failed) toast.warning(`${failed} row${failed === 1 ? "" : "s"} skipped: series not found in the catalogue.`);
      }
      const next = importMode === "replace" ? incoming : mergeSnapshots(snapshot, incoming);
      if (importMode === "replace" && entries.length && !confirm(`Replace your library (${entries.length} series) with ${incoming.entries.length} imported series?`)) return;
      setImporting("Saving…");
      await replaceAll(next);
      toast.success(`Imported ${incoming.entries.length} series`);
    } catch (e) {
      toast.error("Import failed", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setImporting(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 pt-6 sm:px-8 lg:pt-4">
      <header className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl leading-none tracking-tight">Settings</h1>
        </div>
        <Button variant="ghost" size="icon" onClick={close} aria-label="Close settings" title="Close settings" className="-mr-2 shrink-0">
          <X className="!h-5 !w-5" />
        </Button>
      </header>

      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Library</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Default sorting</Label>
              <Select value={prefs.defaultSort} onValueChange={(v) => setPrefs({ defaultSort: v as SortKey })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_KEYS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {SORT_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Streaming region</Label>
              <Select value={prefs.region} onValueChange={(v) => setPrefs({ region: v, regionChosen: true })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REGIONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {new Intl.DisplayNames(undefined, { type: "region" }).of(r) ?? r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your data</CardTitle>
            <CardDescription>Export, back up or import your library.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button variant="secondary" className="px-3 sm:px-5" disabled={!entries.length} onClick={() => download(`seriesvault-library-${stamp}.csv`, toCsv(entries, snapshot.watched), "text/csv;charset=utf-8")}>
                <Download /> Export CSV
              </Button>
              <Button variant="secondary" className="px-3 sm:px-5" disabled={!entries.length} onClick={() => download(`seriesvault-backup-${stamp}.json`, JSON.stringify(snapshot, null, 2), "application/json")}>
                <FileJson /> Export JSON
              </Button>
            </div>
            <div className="rounded-xl border border-dashed border-ink/[0.1] p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button disabled={!!importing} onClick={() => fileRef.current?.click()}>
                  {importing ? <Loader2 className="animate-spin" /> : <Upload />} {importing ?? "Import CSV or backup"}
                </Button>
                <Select value={importMode} onValueChange={(v) => setImportMode(v as "merge" | "replace")}>
                  <SelectTrigger className="w-[200px]" aria-label="Import mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="merge">Merge with library</SelectItem>
                    <SelectItem value="replace">Replace library</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
            </div>
            {mode === "local" && (
              <Button
                variant="ghost"
                className="text-destructive hover:bg-destructive/10"
                disabled={!entries.length}
                onClick={() => confirm("Delete your entire local library and history? Export a backup first if you want to keep it.") && replaceAll({ version: 1, entries: [], watched: {}, manualRatings: [] })}
              >
                Clear local library
              </Button>
            )}
          </CardContent>
        </Card>

        {mode === "supabase" && <CalendarFeedCard />}

        <Card id="integrations">
          <CardHeader>
            <CardTitle>Integrations</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-ink/[0.05] text-sm">
            {!status.data ? (
              <p className="py-3 text-muted-foreground">Checking…</p>
            ) : (
              <>
                <Integration name="TMDB" ok={status.data.tmdb} detail={status.data.tmdb ? "Search, posters, episodes, runtimes and air dates" : "Demo catalogue · set TMDB_API_READ_ACCESS_TOKEN"} />
                <Integration name="JustWatch" ok={status.data.tmdb} detail="Where to watch, via TMDB" />
                <Integration name="Supabase" ok={status.data.supabase} detail={status.data.supabase ? "Sign-in and your library in the cloud" : "Local mode · set NEXT_PUBLIC_SUPABASE_URL / ANON_KEY"} />
                <Integration name="IMDb" ok={status.data.supabaseServiceRole} detail={status.data.supabaseServiceRole ? "Ratings from IMDb's official file, imported daily" : "Set SUPABASE_SERVICE_ROLE_KEY to import IMDb ratings"} />
                <Integration name="OMDb" ok={status.data.omdb} detail={status.data.omdb ? "Backup IMDb ratings for brand-new series" : "Optional · set OMDB_API_KEY"} />
                <Integration name="Vercel" ok={status.data.vercel} offLabel="Local" detail="Hosting and the daily jobs: database ping and IMDb import" />
              </>
            )}
          </CardContent>
        </Card>

        {/* Required by TMDB's terms of use; streaming data is JustWatch's, via TMDB. */}
        <p className="text-[11px] text-muted-foreground/80">
          Metadata and images provided by TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability by JustWatch via TMDB.
        </p>
      </div>
    </div>
  );
}

function Integration({ name, ok, detail, offLabel = "Not configured" }: { name: string; ok: boolean; detail: string; offLabel?: string }) {
  return (
    <div className="flex items-start gap-3 py-3">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-completed" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
      <div>
        <p className="font-medium">{name}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      <span className={cn("ml-auto shrink-0 text-xs", ok ? "text-status-completed" : "text-muted-foreground")}>{ok ? "Connected" : offLabel}</span>
    </div>
  );
}
