"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "./logo";
import { useQuickAdd } from "./quick-add";
import { AccountMenu, ThemeToggle } from "./header-actions";

export function TopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const { open } = useQuickAdd();
  const [q, setQ] = useState("");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    // <main> is the scroll container (see AppShell), not the window.
    const main = document.getElementById("main");
    if (!main) return;
    const onScroll = () => setScrolled(main.scrollTop > 8);
    onScroll();
    main.addEventListener("scroll", onScroll, { passive: true });
    return () => main.removeEventListener("scroll", onScroll);
  }, []);

  // "/" opens Quick add from anywhere, unless you are typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable) return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Discover has its own big search box, so the top bar drops its copy there.
  const showSearch = !pathname.startsWith("/search");

  return (
    <>
      <MobileHeader onAdd={open} />
      <header
        className={`relative z-30 hidden shrink-0 transition-colors duration-300 lg:block ${scrolled ? "border-b border-ink/[0.05] bg-background/80 backdrop-blur-xl" : "bg-transparent"}`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-8">
          {showSearch && (
            <form
              role="search"
              className="relative w-full max-w-md"
              onSubmit={(e) => {
                e.preventDefault();
                router.push(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search");
              }}
            >
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="global-search"
                data-search-input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search series…"
                aria-label="Search series"
                className="h-10 w-full rounded-full border border-ink/[0.07] bg-ink/[0.04] pl-10 pr-4 text-sm placeholder:text-muted-foreground/70 hover:border-ink/15 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary/30 focus-visible:ring-offset-0"
              />
            </form>
          )}
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <AccountMenu />
          </div>
        </div>
      </header>
    </>
  );
}

function MobileHeader({ onAdd }: { onAdd: () => void }) {
  return (
    <header className="relative z-30 shrink-0 border-b border-ink/[0.05] bg-background lg:hidden" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="flex h-14 items-center justify-between px-4">
        <Logo />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Quick add series" onClick={onAdd}>
            <Plus className="!h-5 !w-5" />
          </Button>
          <ThemeToggle />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
