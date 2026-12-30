"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DEFAULT_PREFERENCES, SORT_KEYS, type Preferences } from "@/lib/types";

const KEY = "seriesvault:preferences:v1";
const THEME_COLOR = { dark: "#050505", light: "#F7F5F1" } as const;

interface Ctx {
  prefs: Preferences;
  setPrefs: (patch: Partial<Preferences>) => void;
  loaded: boolean;
}

const PreferencesContext = createContext<Ctx | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setState] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Preferences>;
        setState({
          ...DEFAULT_PREFERENCES,
          ...parsed,
          // Sort keys can be retired (e.g. the old "rating"); fall back to the default.
          defaultSort: parsed.defaultSort && SORT_KEYS.includes(parsed.defaultSort) ? parsed.defaultSort : DEFAULT_PREFERENCES.defaultSort,
          // "Charcoal" and "Midnight" were merged into one dark theme.
          // The default region moved from US to Spain; keep US only if the user picked it.
          region: parsed.regionChosen ? parsed.region ?? DEFAULT_PREFERENCES.region : DEFAULT_PREFERENCES.region,
          theme: parsed.theme === "light" ? "light" : "dark",
        });
      }
    } catch {
      /* ignore corrupt preferences */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", prefs.theme === "light");
    root.classList.toggle("dark", prefs.theme !== "light");
    root.classList.remove("theme-midnight");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[prefs.theme]);
  }, [prefs.theme]);

  const setPrefs = useCallback((patch: Partial<Preferences>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

  return <PreferencesContext.Provider value={{ prefs, setPrefs, loaded }}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used inside PreferencesProvider");
  return ctx;
}
