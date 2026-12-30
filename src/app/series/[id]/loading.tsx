import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-[1440px] px-5 sm:px-8">
      <div className="flex flex-col gap-8 pb-10 pt-6 sm:pt-[14vh] md:flex-row md:items-end md:pt-[180px]">
        <Skeleton className="aspect-[2/3] w-[150px] sm:w-[200px] md:w-[240px]" />
        <div className="flex-1 space-y-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-16 w-3/4 max-w-xl" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-12 w-56 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-10 w-80" />
      <Skeleton className="mt-6 h-40 w-full" />
    </div>
  );
}
