"use client";
import { useEffect } from "react";
import { Toaster as Sonner } from "sonner";
import { usePreferences } from "@/components/providers/preferences-provider";

/**
 * Sonner pauses a toast's timer while the pointer is over it. On a phone a tap
 * fires fake mouse "enter" events but never a "leave", so a touched toast
 * would stay forever. On touch screens those fake events are dropped before
 * they reach the toaster; swiping (pointer events) still works.
 */
function useTouchSafeToasts() {
  useEffect(() => {
    if (!window.matchMedia("(hover: none)").matches) return;
    const drop = (e: Event) => {
      if (e.target instanceof Element && e.target.closest("[data-sonner-toaster]")) e.stopPropagation();
    };
    const types = ["mouseover", "mouseenter", "mousemove"] as const;
    types.forEach((t) => window.addEventListener(t, drop, true));
    return () => types.forEach((t) => window.removeEventListener(t, drop, true));
  }, []);
}

export function Toaster() {
  const { prefs } = usePreferences();
  useTouchSafeToasts();
  return (
    <Sonner
      theme={prefs.theme}
      position="top-center"
      offset={16}
      toastOptions={{
        classNames: {
          toast: "!bg-popover !border !border-ink/[0.08] !text-foreground !rounded-2xl !shadow-2xl",
          description: "!text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground !rounded-full",
        },
      }}
    />
  );
}
