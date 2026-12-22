import type { Metadata } from "next";
import { WatchlistView } from "@/components/watchlist-view";
import { getViewer } from "@/lib/owner";
import { loadWatchlist } from "@/lib/watchlist";

export const metadata: Metadata = { title: "Watchlist séries" };
export const dynamic = "force-dynamic";

export default async function WatchlistSeriesPage() {
  const viewer = await getViewer();
  const rows = await loadWatchlist(viewer?.ownerId ?? null, "tv");
  return (
    <WatchlistView
      kind="tv"
      items={rows.map((i) => ({
        id: i.id,
        tmdbId: i.tmdbId,
        title: i.title,
        year: i.year,
        poster: i.poster,
      }))}
    />
  );
}
