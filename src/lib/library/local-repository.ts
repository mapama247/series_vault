import type { LibrarySnapshot } from "@/lib/types";
import { emptySnapshot, type LibraryChange, type LibraryRepository } from "./repository";

const KEY = "seriesvault:library:v1";

/** Browser-storage repository used when Supabase is not configured. */
export class LocalRepository implements LibraryRepository {
  readonly mode = "local" as const;

  async load(): Promise<LibrarySnapshot> {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return emptySnapshot();
      const parsed = JSON.parse(raw) as LibrarySnapshot;
      return parsed?.version === 1 ? { ...emptySnapshot(), ...parsed } : emptySnapshot();
    } catch {
      return emptySnapshot();
    }
  }

  async commit(_change: LibraryChange, next: LibrarySnapshot): Promise<void> {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch (e) {
      throw new Error(e instanceof DOMException && e.name === "QuotaExceededError" ? "Browser storage is full." : "Could not save to browser storage.");
    }
  }
}
