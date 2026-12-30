"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function SectionHeader({ title, eyebrow, href, action }: { title: string; eyebrow?: string; href?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4 sm:mb-5">
      <div>
        {eyebrow && <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">{eyebrow}</p>}
        <h2 className="font-display text-[28px] leading-none tracking-tight sm:text-[32px]">{title}</h2>
      </div>
      {action}
      {href && (
        <Link href={href} className="group inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
          See all <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

/**
 * Horizontally scrolling row that bleeds to the viewport edge. Scroll padding
 * matches the side padding so snapping keeps the first card on the page margin.
 */
export function Shelf({ children, className, resetKey }: { children: React.ReactNode; className?: string; resetKey?: string }) {
  // When the cards re-order (e.g. once ratings load), scroll snapping would keep
  // the old first card in view; go back to the start instead.
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollLeft = 0;
  }, [resetKey]);
  return (
    <div ref={ref} className={cn("scrollbar-none -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8", className)}>
      {children}
    </div>
  );
}
