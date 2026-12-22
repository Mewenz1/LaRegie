import { PageLoading } from "@/components/page-loading";

/** Même couleur que le côté films : la watchlist garde les mêmes couleurs pour les deux côtés. */
export default function WatchlistSeriesLoading() {
  return <PageLoading label="Chargement des séries de ta watchlist…" tone="film" />;
}
