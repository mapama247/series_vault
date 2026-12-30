"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Measure = "series" | "episodes";

interface Slice {
  genre: string;
  series: number;
  episodes: number;
  color: string;
  label: string;
}

/**
 * Categorical slots validated (adjacent pairs, CVD and normal vision) on the dark
 * card and on white; the light steps sit below 3:1, so every slice also has a
 * printed share and a legend row with its figures.
 */
const SLOTS = ["var(--genre-1)", "var(--genre-2)", "var(--genre-3)", "var(--genre-4)", "var(--genre-5)"];
const MAX_NAMED = SLOTS.length;
const SIZE = 272;
const R = SIZE / 2;
// Big enough that a ~5% slice still fits its share inside.
const MIN_LABEL_SHARE = 0.045;

/**
 * Main-genre split as a pie. Each series counts once (under its first genre),
 * so the slices add up to 100%. The switch picks whether shares count series or
 * episodes. Slice order and colour stay fixed per genre when switching.
 */
export function GenrePie({ genres }: { genres: { genre: string; series: number; episodes: number }[] }) {
  const [measure, setMeasure] = useState<Measure>("series");
  const [hover, setHover] = useState<number | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [tipWidth, setTipWidth] = useState(0);

  const slices = useMemo<Slice[]>(() => {
    // Top genres by episodes keep the same colour and position in both views.
    const named = genres.length > MAX_NAMED + 1 ? genres.slice(0, MAX_NAMED) : genres.slice(0, MAX_NAMED + 1);
    const rest = genres.slice(named.length);
    const out: Slice[] = named.map((g, i) => ({ ...g, color: SLOTS[i] ?? "var(--genre-other)", label: i < MAX_NAMED ? "var(--genre-label)" : "var(--genre-other-label)" }));
    if (rest.length > 0) {
      out.push({
        genre: `Other (${rest.length})`,
        series: rest.reduce((n, g) => n + g.series, 0),
        episodes: rest.reduce((n, g) => n + g.episodes, 0),
        color: "var(--genre-other)",
        label: "var(--genre-other-label)",
      });
    }
    return out;
  }, [genres]);

  const total = slices.reduce((n, s) => n + s[measure], 0);
  const unit = (n: number) => (measure === "series" ? `${n} series` : `${n} ${n === 1 ? "episode" : "episodes"}`);
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  // Angles start at 12 o'clock and run clockwise.
  let acc = 0;
  const arcs = slices.map((s, i) => {
    const share = total ? s[measure] / total : 0;
    const start = acc * 2 * Math.PI;
    acc += share;
    const end = acc * 2 * Math.PI;
    return { s, i, share, start, end };
  });

  const point = (a: number, r: number) => [R + r * Math.sin(a), R - r * Math.cos(a)] as const;
  const path = (start: number, end: number) => {
    const [x0, y0] = point(start, R);
    const [x1, y1] = point(end, R);
    return `M${R},${R} L${x0},${y0} A${R},${R} 0 ${end - start > Math.PI ? 1 : 0} 1 ${x1},${y1} Z`;
  };
  const active = hover !== null ? arcs[hover] : null;
  const tipText = active ? `${active.s.genre} · ${pct(active.s[measure])}% · ${unit(active.s[measure])}` : "";
  // Measure the tooltip so it can be kept inside the chart instead of
  // hanging off the screen for slices at the left or right edge.
  useLayoutEffect(() => {
    setTipWidth(tipRef.current?.offsetWidth ?? 0);
  }, [tipText]);
  const tip = active ? point((active.start + active.end) / 2, R * 0.9) : null;
  const tipLeft = tip ? (tipWidth >= SIZE ? (SIZE - tipWidth) / 2 : Math.min(Math.max(tip[0] - tipWidth / 2, 0), SIZE - tipWidth)) : 0;

  return (
    <div>
      <div className="mb-5 inline-flex rounded-full border border-ink/[0.08] p-0.5 text-xs" role="group" aria-label="Count shares by">
        {(["series", "episodes"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={measure === m}
            onClick={() => setMeasure(m)}
            className={cn("rounded-full px-3 py-1 font-medium capitalize transition-colors", measure === m ? "bg-ink/10 text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {m}
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
        <div className="relative shrink-0" onMouseLeave={() => setHover(null)}>
          <svg
            viewBox={`-2 -2 ${SIZE + 4} ${SIZE + 4}`}
            width={SIZE}
            height={SIZE}
            role="img"
            aria-label={`Main genres by ${measure}: ${arcs.map(({ s }) => `${s.genre} ${pct(s[measure])}%`).join(", ")}`}
            className="overflow-visible"
          >
            {arcs.map(({ s, i, share, start, end }) => {
              if (share === 0) return null;
              const dim = hover !== null && hover !== i;
              const mid = (start + end) / 2;
              const [lx, ly] = point(mid, R * 0.64);
              return (
                <g key={s.genre} onMouseEnter={() => setHover(i)} style={{ opacity: dim ? 0.35 : 1, transition: "opacity 150ms" }}>
                  {share >= 0.9999 ? (
                    <circle cx={R} cy={R} r={R} fill={s.color} />
                  ) : (
                    // A 2px gap in the card colour separates neighbouring slices.
                    <path d={path(start, end)} fill={s.color} stroke="hsl(var(--card))" strokeWidth={2} strokeLinejoin="round" />
                  )}
                  {share >= MIN_LABEL_SHARE ? (
                    <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" className="pointer-events-none text-[12px] font-semibold tabular-nums" style={{ fill: s.label }}>
                      {pct(s[measure])}%
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
          {active && (
            <div
              ref={tipRef}
              className="pointer-events-none absolute z-10 -translate-y-full whitespace-nowrap rounded-lg border border-ink/[0.08] bg-popover px-2.5 py-1.5 text-xs shadow-xl"
              style={{ left: tipLeft, top: tip![1] - 6 }}
            >
              <span className="font-medium text-foreground">{active.s.genre}</span>
              <span className="text-muted-foreground">
                {" "}
                · {pct(active.s[measure])}% · {unit(active.s[measure])}
              </span>
            </div>
          )}
        </div>

        <ul className="w-full min-w-0 flex-1 space-y-2.5">
          {arcs.map(({ s, i }) => (
            <li
              key={s.genre}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              className={cn("flex items-center gap-3 text-sm transition-opacity", hover !== null && hover !== i && "opacity-50")}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.genre}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{unit(s[measure])}</span>
              <span className="w-10 text-right tabular-nums">{pct(s[measure])}%</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

