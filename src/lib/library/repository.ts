import type { LibraryEntry, LibrarySnapshot, ManualRating, RatingProviderId } from "@/lib/types";
import type { EpisodeRef } from "./progress";

/** A single mutation, applied optimistically in the UI then persisted. */
export type LibraryChange =
  | { type: "upsertEntry"; entry: LibraryEntry; seriesChanged?: boolean }
  | { type: "removeEntry"; tmdbId: number }
  /** Undo of removeEntry: the entry, its watched episodes and manual ratings come back. */
  | { type: "restoreEntry"; entry: LibraryEntry; watched: Record<string, string>; manualRatings: ManualRating[] }
  | {
      type: "setWatched";
      entry: LibraryEntry;
      add: (EpisodeRef & { watchedAt: string })[];
      remove: EpisodeRef[];
    }
  | { type: "upsertManualRating"; rating: ManualRating }
  | { type: "removeManualRating"; tmdbId: number; provider: RatingProviderId; scoreType: string }
  | { type: "replaceAll"; snapshot: LibrarySnapshot };

export interface LibraryRepository {
  readonly mode: "local" | "supabase";
  load(): Promise<LibrarySnapshot>;
  /** Persist `change`; `next` is the full state after it (used by snapshot stores). */
  commit(change: LibraryChange, next: LibrarySnapshot): Promise<void>;
}

export const emptySnapshot = (): LibrarySnapshot => ({ version: 1, entries: [], watched: {}, manualRatings: [] });
