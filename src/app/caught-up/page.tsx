import type { Metadata } from "next";
import { LibraryView } from "@/components/library/library-view";

export const metadata: Metadata = { title: "Caught up" };

export default function Page() {
  return <LibraryView status="caught_up" title="Caught up" />;
}
