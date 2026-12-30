"use client";

import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-6 py-28 text-center">
      <h1 className="font-display text-5xl">Something went wrong</h1>
      <p className="mt-3 text-sm text-muted-foreground">An unexpected error interrupted this page. Your library is safe.</p>
      <Button className="mt-8" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
