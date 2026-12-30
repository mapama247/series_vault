import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-6 py-28 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">404</p>
      <h1 className="mt-3 font-display text-5xl">This page is off the air</h1>
      <p className="mt-3 text-sm text-muted-foreground">The page you were looking for doesn&apos;t exist.</p>
      <Button className="mt-8" asChild>
        <Link href="/">Back home</Link>
      </Button>
    </div>
  );
}
