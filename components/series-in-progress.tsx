import Link from "next/link";
import { Poster } from "./poster";
import { SeriesStopButton } from "./series-stop-button";
import { UntrackButton } from "./untrack-button";
import type { SeriesProgressItem } from "@/lib/series-progress";
import type { EnrichedTitle } from "@/lib/types";

function seasonsLabel(watched: number, total: number) {
  return `${watched} saison${watched > 1 ? "s" : ""} sur ${total}`;
}

/** Séries en cours de visionnage ou à l'arrêt, affichées sur la page En cours. */
export function SeriesInProgress({
  items,
  variant = "watching",
}: {
  items: SeriesProgressItem<EnrichedTitle>[];
  variant?: "watching" | "stopped";
}) {
  const isStopped = variant === "stopped";
  const headingId = isStopped ? "series-arret" : "series-en-cours";
  const heading = isStopped ? "À l'arrêt" : "En cours de visionnage";
  const countLabel = isStopped
    ? `${items.length} série${items.length > 1 ? "s" : ""} mise${items.length > 1 ? "s" : ""} à l'arrêt`
    : `${items.length} série${items.length > 1 ? "s" : ""} commencée${items.length > 1 ? "s" : ""} et pas terminée${items.length > 1 ? "s" : ""}`;

  return (
    <section aria-labelledby={headingId} className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label text-accent">Séries</p>
          <h2
            id={headingId}
            className="mt-1.5 font-display text-[clamp(1.5rem,3vw,2rem)] uppercase leading-none"
          >
            {heading}
          </h2>
        </div>
        <p className="text-xs tabular-nums text-faint">{countLabel}</p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {items.map(({ entry, watchedSeasons, totalSeasons, nextSeason }) => {
          const percent = Math.min(100, Math.round((watchedSeasons / totalSeasons) * 100));
          return (
            <li key={entry.tmdbId}>
              <article className="suggestion-card group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-panel">
                <Link
                  href={`/series/${entry.tmdbId}`}
                  className="block flex-1"
                  aria-label={`Voir la fiche de ${entry.title}`}
                >
                  <span className="relative block aspect-[2/3] overflow-hidden bg-raised">
                    <Poster
                      title={entry.title}
                      poster={entry.poster}
                      kindLabel="Série"
                      year={entry.year}
                      tmdbId={entry.tmdbId}
                      kind="tv"
                    />
                  </span>
                  <span className="block px-3 pb-3 pt-3">
                    <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                      {entry.title}
                    </span>
                    <span className="label mt-1.5 block text-faint">
                      {[entry.year, entry.genres[0]].filter(Boolean).join(" · ") || "—"}
                    </span>
                    <span className="mt-2 flex items-center justify-between gap-2 text-[11px] font-semibold tabular-nums text-fg/80">
                      <span>{seasonsLabel(watchedSeasons, totalSeasons)}</span>
                    </span>
                    {watchedSeasons > 0 && nextSeason != null && (
                      <span className="mt-0.5 block text-[11px] text-muted">
                        {isStopped ? `Saison ${nextSeason} non vue` : `Saison ${nextSeason} à voir`}
                      </span>
                    )}
                    <span
                      className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-raised"
                      role="progressbar"
                      aria-label={`Saisons vues de ${entry.title}`}
                      aria-valuemin={0}
                      aria-valuemax={totalSeasons}
                      aria-valuenow={watchedSeasons}
                    >
                      <span
                        className="block h-full rounded-full bg-gradient-to-r from-accent to-accent-2"
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                  </span>
                </Link>
                <div className="mt-auto px-3 pb-3">
                  <SeriesStopButton tmdbId={entry.tmdbId} stopped={isStopped} />
                </div>
                <div className="absolute right-2 top-2 z-10">
                  <UntrackButton tmdbId={entry.tmdbId} title={entry.title} />
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
