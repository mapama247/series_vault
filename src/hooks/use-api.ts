"use client";

import { useEffect, useState } from "react";

const cache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();
const TTL = 5 * 60_000;

export async function fetchJson<T>(url: string): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;
  const pending = inflight.get(url);
  if (pending) return pending as Promise<T>;
  const p = fetch(url)
    .catch(() => {
      // fetch() only rejects when the server can't be reached at all.
      throw new Error("Couldn't reach SeriesVault. Check your connection and try again.");
    })
    .then(async (res) => {
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as { error?: string }).error ?? `Request failed (${res.status})`);
      cache.set(url, { at: Date.now(), data: body });
      return body as T;
    })
    .finally(() => inflight.delete(url));
  inflight.set(url, p);
  return p;
}

/** Minimal cached data hook for the app's own API routes. Pass null to skip. */
export function useApi<T>(url: string | null) {
  const [state, setState] = useState<{ data: T | null; dataUrl: string | null; error: string | null; loading: boolean }>(() => {
    const hit = url ? cache.get(url) : undefined;
    return { data: (hit?.data as T) ?? null, dataUrl: hit ? url : null, error: null, loading: !!url && !hit };
  });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!url) {
      setState({ data: null, dataUrl: null, error: null, loading: false });
      return;
    }
    let active = true;
    const hit = cache.get(url);
    // Keep showing previous data while the next URL loads (dataUrl tells them apart).
    setState((s) => (hit ? { data: hit.data as T, dataUrl: url, error: null, loading: false } : { ...s, error: null, loading: true }));
    fetchJson<T>(url)
      .then((data) => active && setState({ data, dataUrl: url, error: null, loading: false }))
      .catch((e: Error) => active && setState({ data: null, dataUrl: null, error: e.message, loading: false }));
    return () => {
      active = false;
    };
  }, [url, nonce]);

  return {
    ...state,
    retry: () => {
      if (url) cache.delete(url);
      setNonce((n) => n + 1);
    },
  };
}

export function useDebounced<T>(value: T, delay = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
