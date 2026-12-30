import { BarChart3, Bookmark, CheckCircle2, Hourglass, Compass, House, Library, PlayCircle, Settings, type LucideIcon } from "lucide-react";
import type { SeriesStatus } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  status?: SeriesStatus | "all";
}

export const PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Home", icon: House },
  { href: "/search", label: "Discover", icon: Compass },
  { href: "/library", label: "Library", icon: Library, status: "all" },
];

export const COLLECTION_NAV: NavItem[] = [
  { href: "/pending", label: "Pending", icon: Bookmark, status: "planned" },
  { href: "/watching", label: "Watching", short: "Watching", icon: PlayCircle, status: "watching" },
  { href: "/caught-up", label: "Caught up", icon: Hourglass, status: "caught_up" },
  { href: "/completed", label: "Completed", icon: CheckCircle2, status: "completed" },
];

/** On desktop, Statistics sits right under Library. */
export const STATS_NAV: NavItem = { href: "/stats", label: "Statistics", short: "Stats", icon: BarChart3 };

export const SECONDARY_NAV: NavItem[] = [
  STATS_NAV,
  { href: "/settings", label: "Settings", icon: Settings },
];

// Pending, Watching, Caught up and Completed are reached from the Library filters on mobile.
export const MOBILE_NAV: NavItem[] = [PRIMARY_NAV[0], PRIMARY_NAV[1], PRIMARY_NAV[2], SECONDARY_NAV[0]];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
