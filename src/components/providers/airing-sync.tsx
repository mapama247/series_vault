"use client";

import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useLibrary } from "@/components/providers/library-provider";
import { useLiveInfo } from "@/hooks/use-live-info";
import { STATUS_LABELS, type SeriesStatus } from "@/lib/types";

const FOLLOWED: SeriesStatus[] = ["watching", "caught_up", "completed"];

/**
 * Keeps Watching, Caught up and Completed honest using live TMDB data:
 * finishing a running series files it under Caught up, an ended one under
 * Completed, and new episodes of a Caught up series move it back to Watching.
 * Renders nothing.
 */
export function AiringSync() {
  const { entries, ready, syncAiring } = useLibrary();
  const ids = useMemo(
    () => (ready ? entries.filter((e) => FOLLOWED.includes(e.status)).map((e) => e.tmdbId).sort((a, b) => a - b) : []),
    [entries, ready],
  );
  const live = useLiveInfo(ids);
  const running = useRef(false);
  const again = useRef(false);
  // After a failed save (e.g. the database does not know "caught_up" yet), stop for this visit.
  const stopped = useRef(false);

  useEffect(() => {
    if (!ready || stopped.current) return;
    const run = async () => {
      if (running.current) {
        again.current = true;
        return;
      }
      running.current = true;
      const moved: { title: string; status: SeriesStatus }[] = [];
      try {
        do {
          again.current = false;
          for (const id of ids) {
            const info = live[id];
            if (!info) continue;
            const r = await syncAiring(info);
            if (!r.ok) {
              stopped.current = true;
              return;
            }
            if (r.moved) moved.push(r.moved);
          }
        } while (again.current && !stopped.current);
      } finally {
        running.current = false;
        announce(moved);
      }
    };
    void run();
  }, [ids, live, ready, syncAiring]);

  return null;
}

function announce(moved: { title: string; status: SeriesStatus }[]) {
  if (moved.length === 0) return;
  const back = moved.filter((m) => m.status === "watching");
  for (const m of back.slice(0, 3)) toast.success(`New episodes of ${m.title}`, { description: "Moved back to Watching." });
  const rest = moved.filter((m) => m.status !== "watching");
  for (const status of ["caught_up", "completed"] as const) {
    const group = rest.filter((m) => m.status === status);
    if (group.length === 1) toast.message(`${group[0].title} moved to ${STATUS_LABELS[status]}`);
    else if (group.length > 1) toast.message(`${group.length} series moved to ${STATUS_LABELS[status]}`);
  }
}
