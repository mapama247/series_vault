"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogoMark } from "@/components/layout/logo";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/";
  const sb = getSupabaseBrowserClient();
  const [mode, setMode] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(params.get("error") ? { kind: "error", text: "Sign-in didn't complete. The link may have expired or the Google sign-in was cancelled." } : null);

  // Offer only the sign-in methods enabled in Supabase (Authentication → Sign In / Providers),
  // so the page never shows a button or form that would fail. Turning the Email provider off
  // there makes the page Google-only. If the settings can't be read, fall back to email.
  const [providers, setProviders] = useState<{ google: boolean; email: boolean } | null>(null);
  useEffect(() => {
    if (!sb) return;
    let cancelled = false;
    fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY } })
      .then((r) => (r.ok ? r.json() : null))
      .then((settings: { external?: Record<string, boolean> } | null) => {
        if (cancelled) return;
        setProviders(settings ? { google: Boolean(settings.external?.google), email: settings.external?.email !== false } : { google: false, email: true });
      })
      .catch(() => !cancelled && setProviders({ google: false, email: true }));
    return () => {
      cancelled = true;
    };
  }, [sb]);
  const googleEnabled = Boolean(providers?.google);
  const emailEnabled = Boolean(providers?.email);

  const signInWithGoogle = async () => {
    if (!sb) return;
    setBusy(true);
    setMessage(null);
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    // On success the browser is already navigating to Google.
    if (error) {
      setMessage({ kind: "error", text: error.message });
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    setMessage(null);
    const redirect = `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    try {
      if (mode === "magic") {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        setMessage({ kind: "info", text: "Check your inbox for a sign-in link." });
      } else if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (data.session) router.replace(next);
        else setMessage({ kind: "info", text: "Account created. Confirm your email to continue." });
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace(next);
        router.refresh();
      }
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_top,rgb(var(--gold)/0.10),transparent_55%)] px-5">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <LogoMark className="h-12 w-12" />
          <h1 className="mt-5 font-display text-4xl">
            Series<span className="text-gold">Vault</span>
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">Your personal television library.</p>
        </div>
        {!sb ? (
          <div className="mt-8 rounded-2xl border border-ink/[0.06] bg-card p-5 text-sm text-muted-foreground">
            Supabase is not configured, so SeriesVault runs in local mode and no sign-in is needed.
            <Button className="mt-4 w-full" asChild>
              <Link href="/">Open my library</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-4 rounded-2xl border border-ink/[0.06] bg-card p-6">
            {!providers && (
              <div className="flex justify-center py-3 text-muted-foreground" aria-label="Loading sign-in options">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
            {providers && !googleEnabled && !emailEnabled && (
              <p className="text-sm text-muted-foreground">Sign-in is currently turned off. Ask the owner of this SeriesVault for access.</p>
            )}
            {googleEnabled && (
              <Button type="button" variant="outline" size="lg" className="w-full" disabled={busy} onClick={signInWithGoogle}>
                <GoogleIcon /> Continue with Google
              </Button>
            )}
            {googleEnabled && emailEnabled && (
              <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                <span className="h-px flex-1 bg-ink/[0.08]" /> or <span className="h-px flex-1 bg-ink/[0.08]" />
              </div>
            )}
            {!emailEnabled && message && <p className="text-sm text-destructive" role="status">{message.text}</p>}
            {emailEnabled && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {mode !== "magic" && (
                <div className="grid gap-2">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
              )}
              {message && <p className={message.kind === "error" ? "text-sm text-destructive" : "text-sm text-gold-soft"} role="status">{message.text}</p>}
              <Button type="submit" className="w-full" size="lg" disabled={busy}>
                {busy && <Loader2 className="animate-spin" />}
                {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Email me a link"}
              </Button>
              <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                <button type="button" className="hover:text-foreground" onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>
                  {mode === "signup" ? "Have an account? Sign in" : "Create an account"}
                </button>
                <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => setMode(mode === "magic" ? "signin" : "magic")}>
                  <Mail className="h-3 w-3" /> {mode === "magic" ? "Use password" : "Magic link"}
                </button>
              </div>
            </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="h-4 w-4">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}
