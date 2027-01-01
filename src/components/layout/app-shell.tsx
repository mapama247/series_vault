"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";
import { MobileNav } from "./mobile-nav";
import { TopBar } from "./top-bar";

const BARE_ROUTES = ["/login", "/offline"];

/**
 * The page itself never scrolls: the shell fills the screen and only <main>
 * scrolls, so the top bar and the bottom nav sit outside it and cannot be
 * dragged by the phone's scroll bounce or a hiding browser toolbar.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const mainRef = useRef<HTMLElement>(null);

  // A new page starts at the top, as it would with normal page scrolling.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  if (BARE_ROUTES.some((r) => pathname.startsWith(r))) return <>{children}</>;
  return (
    // Follows the visible viewport. On an installed iPhone, globals.css makes the
    // root full height so that viewport reaches the bottom; sizing this box to the
    // screen instead only gets the nav labels cut off.
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-h-0 flex-1 flex-col lg:pl-[248px]">
        <TopBar />
        <main id="main" ref={mainRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4 sm:pb-10 lg:pb-16">
          {children}
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
