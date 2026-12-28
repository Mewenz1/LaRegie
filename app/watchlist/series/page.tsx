import type { Metadata } from "next";
import { WatchlistView } from "@/components/watchlist-view";
import { getViewer } from "@/lib/owner";
import { loadWatchlistEnriched } from "@/lib/watchlist";

export const metadata: Metadata = { title: "Watchlist séries" };
export const dynamic = "force-dynamic";

export default async function WatchlistSeriesPage() {
  const viewer = await getViewer();
  const rows = await loadWatchlistEnriched(viewer?.ownerId ?? null, "tv");
  return (
    <WatchlistView
      kind="tv"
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
