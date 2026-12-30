"use client";

import Image, { type ImageLoader } from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

const POSTER_WIDTHS = [154, 185, 342, 500, 780] as const;
const BACKDROP_WIDTHS = [300, 780, 1280] as const;

/** Serve TMDB's own pre-sized renditions instead of re-optimising images. */
const tmdbLoader =
  (widths: readonly number[]): ImageLoader =>
  ({ src, width }) => {
    const w = widths.find((x) => x >= width) ?? "original";
    return `https://image.tmdb.org/t/p/${typeof w === "number" ? `w${w}` : w}${src}`;
  };

const posterLoader = tmdbLoader(POSTER_WIDTHS);
const backdropLoader = tmdbLoader(BACKDROP_WIDTHS);

function hue(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

/** Typographic title card shown when no artwork is available. Never a fake poster. */
function TitleCard({ title, year, compact }: { title: string; year?: string | null; compact?: boolean }) {
  const h = hue(title);
  return (
    <div
      className="absolute inset-0 flex flex-col justify-between overflow-hidden p-[9%]"
      style={{
        background: `linear-gradient(160deg, hsl(${h} 18% 17%) 0%, hsl(${h} 14% 10%) 55%, #0c0d10 100%)`,
      }}
    >
      <div className="grain absolute inset-0 opacity-60" />
      <div className="relative h-px w-1/3 bg-gold/60" />
      <div className="relative">
        <p className={cn("font-display leading-[1.05] text-white/90 text-balance", compact ? "text-base" : "text-[clamp(1rem,2.2vw,1.65rem)]")}>
          {title}
        </p>
        {year && <p className="mt-2 text-[10px] uppercase tracking-[0.25em] text-gold/80">{year}</p>}
      </div>
    </div>
  );
}

export function Poster({
  path,
  title,
  year,
  className,
  sizes = "(max-width: 640px) 45vw, (max-width: 1024px) 25vw, 200px",
  priority,
  compact,
}: {
  path: string | null | undefined;
  title: string;
  year?: string | null;
  className?: string;
  sizes?: string;
  priority?: boolean;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative aspect-[2/3] overflow-hidden rounded-xl bg-card ring-1 ring-ink/[0.06]", className)}>
      {path && !failed ? (
        <Image
          loader={posterLoader}
          src={path}
          alt={`${title} poster`}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <TitleCard title={title} year={year} compact={compact} />
      )}
    </div>
  );
}

export function Backdrop({ path, alt, className, priority }: { path: string | null | undefined; alt: string; className?: string; priority?: boolean }) {
  if (!path) return null;
  return <Image loader={backdropLoader} src={path} alt={alt} fill priority={priority} sizes="100vw" className={cn("object-cover", className)} />;
}

/** `plainTitle` turns off the browser tooltip where the page draws its own. */
export function ProviderLogo({ path, name, size = 36, className, plainTitle = false }: { path: string | null; name: string; size?: number; className?: string; plainTitle?: boolean }) {
  if (!path) return null;
  return (
    <Image
      loader={tmdbLoader([45, 92, 154])}
      src={path}
      alt={name}
      title={plainTitle ? undefined : name}
      width={size}
      height={size}
      className={cn("rounded-lg ring-1 ring-ink/10", className)}
    />
  );
}
