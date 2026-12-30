import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  // Static asset: bypass the TMDB image loader.
  return <Image src="/logo.png" alt="" width={256} height={256} unoptimized priority className={cn("h-8 w-8 object-contain", className)} />;
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", className)} aria-label="SeriesVault home">
      <LogoMark />
      <span className="font-display text-[22px] leading-none tracking-tight">
        Series<span className="text-gold">Vault</span>
      </span>
    </Link>
  );
}
