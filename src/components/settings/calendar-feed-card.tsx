"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Copy, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

async function call(method: "GET" | "POST"): Promise<string | null> {
  const res = await fetch("/api/calendar/link", { method, cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { token?: string | null; error?: string };
  if (!res.ok) throw new Error(body.error ?? "The calendar link could not be loaded.");
  return body.token ?? null;
}

/**
 * The private link Google Calendar subscribes to ("From URL"). Episodes of
 * Watching and Caught up series show up there as a calendar named SeriesVault.
 */
export function CalendarFeedCard() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call("GET").then(setToken, (e: Error) => {
      setError(e.message);
      setToken(null);
    });
  }, []);

  const url = token ? `${location.origin}/api/calendar/${token}.ics` : null;

  const create = async (reset: boolean) => {
    if (reset && !confirm("Reset the link? The old one stops working, so you'll need to add the new one to Google Calendar again.")) return;
    setBusy(true);
    try {
      setToken(await call("POST"));
      setError(null);
      if (reset) toast.success("New link created");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The link could not be created.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it by hand.");
    }
  };

  return (
    <Card id="calendar">
      <CardHeader>
        <CardTitle>Calendar feed</CardTitle>
        <CardDescription>Upcoming episodes of your Watching and Caught up series, as a calendar named SeriesVault.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {token === undefined ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : !url ? (
          <>
            {error && <p className="text-xs text-destructive">{error}</p>}
            <Button disabled={busy} onClick={() => create(false)}>
              {busy ? <Loader2 className="animate-spin" /> : <CalendarPlus />} Create calendar link
            </Button>
          </>
        ) : (
          <>
            <p className="select-all break-all rounded-xl border border-ink/[0.08] bg-ink/[0.03] px-3 py-2 font-mono text-xs">{url}</p>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button variant="secondary" className="px-3 sm:px-5" onClick={copy}>
                <Copy /> Copy link
              </Button>
              <Button variant="ghost" className="px-3 text-muted-foreground sm:px-5" disabled={busy} onClick={() => create(true)}>
                {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} Reset link
              </Button>
            </div>
            <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
              <li>On a computer, open Google Calendar on the web.</li>
              <li>Next to “Other calendars”, choose + and then “From URL”.</li>
              <li>Paste the link and add the calendar. It then appears in the phone app too.</li>
            </ol>
            <p className="text-xs text-muted-foreground">Keep the link private: anyone who has it can see which episodes are coming up for you. Google refreshes it every few hours.</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
