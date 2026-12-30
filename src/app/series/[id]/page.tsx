import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { catalog } from "@/lib/tmdb/catalog";
import { SeriesDetail } from "@/components/detail/series-detail";

type Props = { params: Promise<{ id: string }> };

async function load(idParam: string) {
  if (!/^\d{1,9}$/.test(idParam)) notFound();
  const id = Number(idParam);
  try {
    return { id, res: await catalog.details(id, process.env.DEFAULT_REGION || "US") };
  } catch (e) {
    console.error("[series] catalogue error", e);
    return { id, res: null, failed: true };
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { res } = await load((await params).id);
  return { title: res?.data.title ?? "Series", description: res?.data.overview?.slice(0, 160) };
}

export default async function SeriesPage({ params }: Props) {
  const { id, res } = await load((await params).id);
  // Not in the catalogue (e.g. demo mode): the client falls back to the library copy, if any.
  return <SeriesDetail tmdbId={id} initial={res?.data ?? null} source={res?.source ?? null} />;
}
