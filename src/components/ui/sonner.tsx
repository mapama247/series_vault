"use client";
import { Toaster as Sonner } from "sonner";
import { usePreferences } from "@/components/providers/preferences-provider";

export function Toaster() {
  const { prefs } = usePreferences();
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
