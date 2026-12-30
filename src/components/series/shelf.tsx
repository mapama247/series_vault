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
 * Horizontally scrolling row that bleeds to the viewport edge. It scrolls
 * freely, without snapping: snapping made slow swipes jump a whole card.
 */
export function Shelf({ children, className, resetKey }: { children: React.ReactNode; className?: string; resetKey?: string }) {
  // When the cards re-order (e.g. once ratings load), go back to the start,
  // but never once the user has touched the row: that would yank it away.
  const ref = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  useLayoutEffect(() => {
    if (ref.current && !touched.current) ref.current.scrollLeft = 0;
  }, [resetKey]);
  const touch = () => {
    touched.current = true;
  };
  return (
    <div
      ref={ref}
      onPointerDown={touch}
      onTouchStart={touch}
      onWheel={touch}
      className={cn("scrollbar-none -mx-5 flex gap-4 overflow-x-auto overscroll-x-contain px-5 pb-2 sm:-mx-8 sm:px-8", className)}
    >
      {children}
    </div>
  );
}
