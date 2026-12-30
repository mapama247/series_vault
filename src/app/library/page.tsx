import type { Metadata } from "next";
import { LibraryPageView } from "@/components/library/library-view";

export const metadata: Metadata = { title: "Library" };

export default function Page() {
  return <LibraryPageView title="Library" />;
}
