import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverView } from "@/components/search/discover-view";
import { PosterGridSkeleton } from "@/components/series/series-card";

export const metadata: Metadata = { title: "Discover" };

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1440px] px-5 pt-24 sm:px-8"><PosterGridSkeleton /></div>}>
      <DiscoverView />
    </Suspense>
  );
}
