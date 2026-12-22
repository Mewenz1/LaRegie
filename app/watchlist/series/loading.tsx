import { PageLoading } from "@/components/page-loading";

/** Couleur de l'espace séries pour la watchlist séries. */
export default function WatchlistSeriesLoading() {
  return <PageLoading label="Chargement des séries de ta watchlist…" tone="tv" />;
}
