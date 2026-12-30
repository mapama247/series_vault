import type { RatingProviderId, RatingValue } from "@/lib/types";

export interface ExternalIds {
  tmdbId: number;
  imdbId: string | null;
}

export type ProviderStatus = "ok" | "unavailable" | "not_configured" | "error";

export interface ProviderResult {
  provider: RatingProviderId;
  name: string;
  status: ProviderStatus;
  values: RatingValue[];
  /** Human-readable explanation when nothing is shown. */
  message?: string;
  attribution: string;
  homepage: string | null;
  fetchedAt: string;
}

/**
 * A rating integration. Each provider is independent: add a new file in
 * ./providers and register it in ./registry.ts. Providers must:
 *  - match by external ID (never by title alone),
 *  - return real values only (empty `values` + status when unavailable),
 *  - only use official or properly licensed data access.
 */
export interface RatingProvider {
  id: RatingProviderId;
  name: string;
  /** Short description of the data access route, shown in Settings. */
  via: string;
  isConfigured(): boolean;
  fetch(ids: ExternalIds): Promise<ProviderResult>;
}
