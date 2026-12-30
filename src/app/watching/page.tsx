import type { Metadata } from "next";
import { LibraryView } from "@/components/library/library-view";

export const metadata: Metadata = { title: "Watching" };

export default function Page() {
  return <LibraryView status="watching" title="Watching" />;
}
