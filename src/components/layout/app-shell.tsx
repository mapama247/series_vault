"use client";

import { useEffect, useRef, useState } from "react";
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
/**
 * Height for the installed iPhone app, or null to fill the viewport. With a
 * translucent status bar, iOS reports the viewport (100dvh and even a fixed
 * inset-0 box) as the screen minus the status bar, which left a black strip
 * under the bottom nav. `navigator.standalone` is only true there, so the
 * shell is sized to the real screen instead; elsewhere nothing changes.
 */
function useIosStandaloneHeight(): number | null {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (!(navigator as Navigator & { standalone?: boolean }).standalone) return;
    // iOS keeps screen.width/height in portrait terms whatever the orientation.
    const measure = () => {
      const landscape = window.matchMedia("(orientation: landscape)").matches;
      const full = landscape ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
      setHeight(Math.max(full, window.innerHeight));
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);
  return height;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const mainRef = useRef<HTMLElement>(null);
  const iosHeight = useIosStandaloneHeight();

  // A new page starts at the top, as it would with normal page scrolling.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  if (BARE_ROUTES.some((r) => pathname.startsWith(r))) return <>{children}</>;
  return (
    // Pinned to the screen edges; on an installed iPhone, sized to the real screen (see above).
    <div className={iosHeight ? "fixed inset-x-0 top-0 flex flex-col overflow-hidden" : "fixed inset-0 flex flex-col overflow-hidden"} style={iosHeight ? { height: iosHeight } : undefined}>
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
