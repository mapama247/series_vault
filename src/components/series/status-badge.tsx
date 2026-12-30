import { STATUS_LABELS, type SeriesStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export const STATUS_DOT: Record<SeriesStatus, string> = {
  planned: "bg-status-planned",
  watching: "bg-status-watching",
  caught_up: "bg-status-caught",
  completed: "bg-status-completed",
  dropped: "bg-status-dropped",
};

export function StatusBadge({ status, className }: { status: SeriesStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/90 backdrop-blur-md",
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_DOT[status])} />
      {STATUS_LABELS[status]}
    </span>
  );
}
