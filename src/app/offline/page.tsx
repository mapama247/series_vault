import Link from "next/link";
import { LogoMark } from "@/components/layout/logo";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <LogoMark className="mx-auto h-12 w-12" />
        <h1 className="mt-6 font-display text-4xl">You&apos;re offline</h1>
        <p className="mt-2 text-sm text-muted-foreground">Reconnect to search the catalogue and sync your library.</p>
        <Link href="/" className="mt-6 inline-block text-sm text-primary hover:underline">
          Try again
        </Link>
      </div>
    </div>
  );
}
