"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { HardDrive, LogOut, Moon, Settings, Sun, UserRound } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const THEME_NAMES = { dark: "Dark", light: "Light" } as const;

/** One click switches between the dark and light themes. The icon shows the theme you would switch to. */
export function ThemeToggle() {
  const { prefs, setPrefs } = usePreferences();
  const next = prefs.theme === "dark" ? "light" : "dark";
  const label = `Theme: ${THEME_NAMES[prefs.theme]}. Switch to ${THEME_NAMES[next]}`;
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} onClick={() => setPrefs({ theme: next })}>
      {prefs.theme === "dark" ? <Sun className="!h-5 !w-5" /> : <Moon className="!h-5 !w-5" />}
    </Button>
  );
}

/** Account button: who is signed in, a link to Settings, and sign-out. */
export function AccountMenu() {
  const { mode, user } = useLibrary();
  const router = useRouter();
  const meta = (user?.user_metadata ?? {}) as { avatar_url?: string; full_name?: string; name?: string };
  const avatar = mode === "supabase" ? meta.avatar_url : undefined;
  const name = meta.full_name || meta.name;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Account" title="Account" className="overflow-hidden">
          {avatar ? (
            // Google profile pictures come from another host; a plain img keeps them out of the TMDB image loader.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full object-cover" />
          ) : (
            <UserRound className="!h-5 !w-5" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {mode === "supabase" && user ? (
          <DropdownMenuLabel className="font-normal normal-case tracking-normal">
            {name && <span className="block truncate text-sm font-medium text-foreground">{name}</span>}
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </DropdownMenuLabel>
        ) : (
          <DropdownMenuLabel className="flex items-start gap-2 font-normal normal-case tracking-normal">
            <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Local mode: your library is stored in this browser.</span>
          </DropdownMenuLabel>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        {mode === "supabase" && (
          <DropdownMenuItem
            onSelect={async () => {
              await getSupabaseBrowserClient()?.auth.signOut();
              router.push("/login");
              router.refresh();
            }}
          >
            <LogOut /> Sign out
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
