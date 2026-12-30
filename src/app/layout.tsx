import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { LibraryProvider } from "@/components/providers/library-provider";
import { AiringSync } from "@/components/providers/airing-sync";
import { RecommendationsWarmup } from "@/hooks/use-recommendations";
import { RuntimeBackfill } from "@/components/providers/runtime-backfill";
import { ServiceWorkerRegister } from "@/components/providers/sw-register";
import { QuickAddProvider } from "@/components/layout/quick-add";
import { AppShell } from "@/components/layout/app-shell";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const THEME_BOOT = `try{var t=JSON.parse(localStorage.getItem("seriesvault:preferences:v1")||"{}").theme;if(t==="light"){var r=document.documentElement;r.classList.remove("dark");r.classList.add("light")}}catch(e){}`;

const sans = Geist({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
// Monospaced digits for the scoreboard on Statistics.
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "SeriesVault", template: "%s · SeriesVault" },
  description: "Your personal library for television: track seasons, episodes, ratings and everything you want to watch next.",
  applicationName: "SeriesVault",
  appleWebApp: { capable: true, title: "SeriesVault", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icons/icon-transparent-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#050505",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before first paint so light mode never flashes dark. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="font-sans">
        <PreferencesProvider>
          <LibraryProvider>
            <AiringSync />
            <RecommendationsWarmup />
            <RuntimeBackfill />
            <QuickAddProvider>
              <AppShell>{children}</AppShell>
            </QuickAddProvider>
          </LibraryProvider>
          <Toaster />
        </PreferencesProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
