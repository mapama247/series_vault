/**
 * Total watch time as an arena scoreboard: glowing amber digits on a dark
 * panel.
 * In light mode it becomes an ivory board with bronze digits; the
 * dark: classes give the original night-time board.
 */
export function WatchClock({ minutes }: { minutes: number }) {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const spoken = `${days} ${days === 1 ? "day" : "days"}, ${hours} ${hours === 1 ? "hour" : "hours"} and ${mins} ${mins === 1 ? "minute" : "minutes"}`;

  return (
    <section aria-label="Time watched" className="mx-auto w-full max-w-2xl">
      <div className="relative overflow-hidden rounded-[28px] border border-[#e3dccd] bg-[linear-gradient(180deg,#fdfbf6_0%,#f1ebdf_100%)] px-5 pb-6 pt-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_24px_48px_-30px_rgba(90,70,30,0.35)] dark:border-white/10 dark:bg-[linear-gradient(180deg,#17171a_0%,#0b0b0d_100%)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_30px_60px_-30px_rgba(0,0,0,0.8)] sm:px-10 sm:pb-8 sm:pt-6">
        {/* Bolts in the corners of the board. */}
        {["left-3 top-3", "right-3 top-3", "bottom-3 left-3", "bottom-3 right-3"].map((pos) => (
          <span key={pos} aria-hidden className={`absolute h-1.5 w-1.5 rounded-full bg-[#cfc6b3] shadow-[inset_0_1px_1px_rgba(0,0,0,0.25)] dark:bg-white/15 dark:shadow-[inset_0_1px_1px_rgba(0,0,0,0.6)] ${pos}`} />
        ))}
        <p className="text-center text-[11px] font-semibold uppercase tracking-[0.35em] text-[#8a7f6a] dark:text-white/45">Time watched</p>
        <p className="sr-only">{spoken}</p>
        <div aria-hidden className="mt-4 flex items-start justify-center gap-2 sm:gap-4">
          <Unit value={days} pad={2} label="Days" />
          <Colon />
          <Unit value={hours} pad={2} label="Hours" />
          <Colon />
          <Unit value={mins} pad={2} label="Minutes" />
        </div>
      </div>
    </section>
  );
}

function Unit({ value, pad, label }: { value: number; pad: number; label: string }) {
  const digits = String(value).padStart(pad, "0");
  return (
    <div className="flex flex-col items-center">
      <div className="grid rounded-xl border border-[#ddd4c2] bg-[#ece5d6] px-2 py-1.5 shadow-[inset_0_2px_6px_rgba(90,70,30,0.18)] dark:border-black/60 dark:bg-black/70 dark:shadow-[inset_0_2px_8px_rgba(0,0,0,0.9)] sm:px-3 sm:py-2">
        <span className="col-start-1 row-start-1 font-mono text-[clamp(2.75rem,11vw,5.5rem)] font-bold leading-none tracking-[0.04em] text-[#a8620a] tabular-nums [text-shadow:0_1px_0_rgba(255,255,255,0.6)] dark:text-[#ffb020] dark:[text-shadow:0_0_6px_rgba(255,176,32,0.75),0_0_22px_rgba(255,120,0,0.45)]">
          {digits}
        </span>
      </div>
      <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[#8a7f6a] dark:text-white/45">{label}</span>
    </div>
  );
}

function Colon() {
  return (
    <span className="flex h-[clamp(3.6rem,13vw,7rem)] flex-col justify-center gap-[clamp(0.5rem,2vw,1rem)]">
      {[0, 1].map((i) => (
        <span key={i} className="h-[clamp(0.35rem,1.2vw,0.6rem)] w-[clamp(0.35rem,1.2vw,0.6rem)] rounded-full bg-[#a8620a] dark:bg-[#ffb020] dark:shadow-[0_0_8px_rgba(255,176,32,0.8)]" />
      ))}
    </span>
  );
}
