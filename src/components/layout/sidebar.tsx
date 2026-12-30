"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { useLibrary } from "@/components/providers/library-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { COLLECTION_NAV, PRIMARY_NAV, SECONDARY_NAV, STATS_NAV, isActive, type NavItem } from "./nav-items";
import { useQuickAdd } from "./quick-add";

function NavLink({ item, count }: { item: NavItem; count?: number }) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors",
        active ? "bg-ink/[0.06] text-foreground" : "text-muted-foreground hover:bg-ink/[0.03] hover:text-foreground",
      )}
    >
      {active && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />}
      <Icon className={cn("h-[18px] w-[18px] transition-colors", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
      <span className="flex-1">{item.label}</span>
      {count !== undefined && count > 0 && <span className="text-xs tabular-nums text-muted-foreground">{count}</span>}
    </Link>
  );
}

export function Sidebar() {
  const { entries } = useLibrary();
  const { open } = useQuickAdd();
  const count = (status?: NavItem["status"]) =>
    status === undefined ? undefined : status === "all" ? entries.length : entries.filter((e) => e.status === status).length;

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-ink/[0.05] bg-background/95 px-4 py-6 lg:flex">
      <Logo className="px-2" />
      <Button onClick={open} className="mt-8 w-full justify-start" size="default" aria-keyshortcuts="/">
        <Plus /> Quick add series
        <kbd className="ml-auto rounded border border-primary-foreground/25 px-1.5 text-[10px] font-medium opacity-70">/</kbd>
      </Button>
      <nav className="mt-7 flex flex-1 flex-col gap-6 overflow-y-auto" aria-label="Main">
        <div className="space-y-0.5">
          {PRIMARY_NAV.map((item) => (
            <NavLink key={item.href} item={item} count={count(item.status)} />
          ))}
          <NavLink item={STATS_NAV} />
        </div>
        <div className="space-y-0.5">
          <p className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/60">Collections</p>
          {COLLECTION_NAV.map((item) => (
            <NavLink key={item.href} item={item} count={count(item.status)} />
          ))}
        </div>
        <div className="mt-auto space-y-0.5">
          {SECONDARY_NAV.filter((item) => item !== STATS_NAV).map((item) => (
            <NavLink key={item.href} item={item} />
          ))}
        </div>
      </nav>
    </aside>
  );
}
