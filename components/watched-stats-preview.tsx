import Link from "next/link";
import { StatsRatingChart } from "./stats-rating-chart";
import type { WatchedStats } from "@/lib/stats";
import type { MediaKind } from "@/lib/types";

function formatStars(average: number | null): string {
  if (average == null) return "—";
  return `${(average / 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5`;
}

/** Extrait des statistiques affiché sur Mes films / Mes séries : note moyenne et notes par étoile. */
export function WatchedStatsPreview({
  stats,
  kind,
  hrefFor,
  selected,
  clearHref,
}: {
  stats: WatchedStats;
  kind: MediaKind;
  hrefFor: (stars: number) => string;
  selected: number | null;
  clearHref: string;
}) {
  const noun = kind === "film" ? "films" : "séries";
  const statsHref = kind === "film" ? "/stats" : "/stats?type=tv";
  return (
    <section className="card-surface relative mt-6 overflow-hidden p-4 sm:p-5" aria-label={`Aperçu de tes statistiques ${noun}`}>
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r to-transparent ${
          kind === "film" ? "from-accent-2 via-accent" : "from-accent via-accent-2"
        }`}
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={`label ${kind === "film" ? "text-accent-2" : "text-accent"}`}>Aperçu de tes statistiques</h2>
          <dl className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <div className="flex items-baseline gap-1.5">
              <dt className="text-[11px] text-faint">Moyenne</dt>
              <dd className="font-display text-xl tabular-nums leading-none">{formatStars(stats.average)}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="text-[11px] text-faint">Notés</dt>
              <dd className="font-display text-xl tabular-nums leading-none">
                {stats.rated.toLocaleString("fr-FR")}
                <span className="text-sm text-muted"> / {stats.count.toLocaleString("fr-FR")}</span>
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="text-[11px] text-faint">Coups de cœur</dt>
              <dd className="font-display text-xl tabular-nums leading-none">{stats.favorites.toLocaleString("fr-FR")}</dd>
            </div>
          </dl>
        </div>
        <Link
          href={statsHref}
          className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-xs font-semibold text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
        >
          Voir mes statistiques
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      {stats.rated > 0 ? (
        <div className="mt-4 border-t border-line-soft pt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="label text-faint">Notes par étoile</p>
            {selected != null && (
              <Link href={clearHref} className="chip px-2.5 py-1 text-[11px]">
                Toutes les notes
              </Link>
            )}
          </div>
          <div className="mt-3">
            <StatsRatingChart ratings={stats.ratings} hrefFor={hrefFor} selected={selected} />
          </div>
        </div>
      ) : (
        <p className="mt-4 border-t border-line-soft pt-4 text-sm text-muted">Aucune note pour l&apos;instant.</p>
      )}
    </section>
  );
}
