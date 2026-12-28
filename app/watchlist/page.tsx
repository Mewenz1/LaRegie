import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WatchlistView } from "@/components/watchlist-view";
import { getViewer } from "@/lib/owner";
import { loadWatchlistEnriched } from "@/lib/watchlist";

export const metadata: Metadata = { title: "Watchlist" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

export default async function WatchlistPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rawType = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  if (rawType === "tv") redirect("/watchlist/series");

  const viewer = await getViewer();
  const rows = await loadWatchlistEnriched(viewer?.ownerId ?? null, "film");
  return (
    <WatchlistView
      kind="film"
      items={rows.map((i) => ({
        id: i.id,
        tmdbId: i.tmdbId,
        title: i.title,
        year: i.year,
        poster: i.poster,
        createdAt: new Date(i.createdAt).toISOString(),
        score: i.score,
        voteAverage: i.voteAverage,
        runtime: i.runtime,
        seasons: i.seasons,
        releaseDate: i.releaseDate,
      }))}
    />
  );
}
