import type { LibraryEntry, LibrarySnapshot, Priority, Series, SeriesStatus, WatchedMap } from "@/lib/types";
import { SERIES_STATUSES } from "@/lib/types";
import { allEpisodes, episodeKey, episodesBefore, watchedCount, deriveProgress } from "./progress";

export const CSV_COLUMNS = [
  "tmdb_id",
  "imdb_id",
  "title",
  "status",
  "current_season",
  "current_episode",
  "episodes_watched",
  "total_episodes",
  "priority",
  "date_added",
  "date_started",
  "date_completed",
  "last_watched_at",
  "notes",
] as const;

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(entries: LibraryEntry[], watched: WatchedMap): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const e of entries) {
    lines.push(
      [
        e.tmdbId,
        e.series.imdbId,
        e.series.title,
        e.status,
        e.currentSeason,
        e.currentEpisode,
        watchedCount(e.series, watched[e.tmdbId]),
        e.series.totalEpisodes,
        e.priority,
        e.dateAdded,
        e.dateStarted,
        e.dateCompleted,
        e.lastWatchedAt,
        e.notes,
      ]
        .map(esc)
        .join(","),
    );
  }
  return lines.join("\r\n");
}

/** RFC 4180-style parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!header) return [];
  const keys = header.map((h) => h.trim().toLowerCase().replace(/^﻿/, ""));
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").replace(/^'(?=[=+\-@])/, "")])));
}

const iso = (v: string | undefined) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/** Build a library entry + watched set from a CSV row and fresh catalogue metadata. */
export function entryFromCsvRow(row: Record<string, string>, series: Series): { entry: LibraryEntry; watched: Record<string, string> } {
  const status = (SERIES_STATUSES as readonly string[]).includes(row.status) ? (row.status as SeriesStatus) : "planned";
  const prio = Number(row.priority);
  const added = iso(row.date_added) ?? new Date().toISOString();
  const watchedAt = iso(row.last_watched_at) ?? iso(row.date_completed) ?? added;

  const base: LibraryEntry = {
    tmdbId: series.tmdbId,
    series,
    status,
    currentSeason: Number(row.current_season) || 1,
    currentEpisode: Number(row.current_episode) || 1,
    notes: row.notes ?? "",
    priority: ([0, 1, 2, 3].includes(prio) ? prio : 0) as Priority,
    dateAdded: added,
    dateStarted: iso(row.date_started),
    dateCompleted: iso(row.date_completed),
    lastWatchedAt: iso(row.last_watched_at),
  };

  const watched: Record<string, string> = {};
  const eps = status === "completed" ? allEpisodes(series) : episodesBefore(series, { season: base.currentSeason, episode: base.currentEpisode });
  // Respect an explicit episodes_watched count if it is smaller than the pointer implies.
  const limit = row.episodes_watched ? Math.min(Number(row.episodes_watched) || 0, eps.length) : eps.length;
  eps.slice(0, limit).forEach((e) => (watched[episodeKey(e.season, e.episode)] = watchedAt));

  const derived = deriveProgress(base, watched, watchedAt);
  // Keep the user's chosen status (e.g. dropped) unless progress makes it completed.
  const entry = { ...base, ...derived, status: derived.status === "completed" ? "completed" : status } as LibraryEntry;
  return { entry, watched };
}

export function mergeSnapshots(base: LibrarySnapshot, incoming: LibrarySnapshot): LibrarySnapshot {
  const ids = new Set(incoming.entries.map((e) => e.tmdbId));
  return {
    version: 1,
    entries: [...incoming.entries, ...base.entries.filter((e) => !ids.has(e.tmdbId))],
    watched: { ...base.watched, ...incoming.watched },
    manualRatings: [...base.manualRatings.filter((r) => !ids.has(r.tmdbId)), ...incoming.manualRatings],
  };
}

export function isSnapshot(v: unknown): v is LibrarySnapshot {
  const s = v as LibrarySnapshot;
  return !!s && s.version === 1 && Array.isArray(s.entries) && typeof s.watched === "object" && Array.isArray(s.manualRatings);
}
