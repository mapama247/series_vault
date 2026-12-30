import type { Metadata } from "next";
import { LibraryView } from "@/components/library/library-view";

export const metadata: Metadata = { title: "Completed" };

export default function Page() {
  return <LibraryView status="completed" title="Completed" />;
}
