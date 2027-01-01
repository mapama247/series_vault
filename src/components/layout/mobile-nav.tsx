"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { MOBILE_NAV, isActive } from "./nav-items";

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="pb-nav-safe relative z-40 shrink-0 border-t border-ink/[0.06] bg-background lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {MOBILE_NAV.map((item) => {
          const active = isActive(pathname, item.href) || (item.href === "/library" && ["/pending", "/watching", "/caught-up", "/completed"].some((p) => pathname.startsWith(p)));
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors", active ? "text-primary" : "text-muted-foreground")}
              >
                <Icon className="h-[26px] w-[26px]" strokeWidth={active ? 2.2 : 1.8} />
                {item.short ?? item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
