import Link from "next/link";
import { Poster } from "./poster";
import { NextEpisodeButton } from "./next-episode-button";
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
      <h2 id={headingId} className="sr-only">
        {heading}
      </h2>
      <p className="text-xs tabular-nums text-faint">{countLabel}</p>
      <ul className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {items.map(({
          entry,
          watchedSeasons,
          totalSeasons,
          nextSeason,
          nextEpisode,
          watchedEpisodes,
          totalEpisodes,
        }) => {
          const hasEpisodes = totalEpisodes > 0;
          const done = hasEpisodes ? watchedEpisodes : watchedSeasons;
          const all = hasEpisodes ? totalEpisodes : totalSeasons;
          const percent = all > 0 ? Math.min(100, Math.round((done / all) * 100)) : 0;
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
                    <span className="label mt-1.5 block truncate text-faint">
                      {[entry.year, entry.genres[0]].filter(Boolean).join(" · ") || "—"}
                    </span>
                    <span className="mt-2 block text-[12px] font-semibold tabular-nums text-fg/90">
                      {nextEpisode
                        ? `Saison ${nextEpisode.season} · Épisode ${nextEpisode.episode}`
                        : nextSeason != null
                          ? `Saison ${nextSeason} à voir`
                          : seasonsLabel(watchedSeasons, totalSeasons)}
                    </span>
                    <span className="mt-0.5 block text-[11px] tabular-nums text-muted">
                      {hasEpisodes
                        ? `${watchedEpisodes} épisode${watchedEpisodes > 1 ? "s" : ""} sur ${totalEpisodes}`
                        : seasonsLabel(watchedSeasons, totalSeasons)}
                    </span>
                    <span
                      className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-raised"
                      role="progressbar"
                      aria-label={hasEpisodes ? `Épisodes vus de ${entry.title}` : `Saisons vues de ${entry.title}`}
                      aria-valuemin={0}
                      aria-valuemax={all}
                      aria-valuenow={done}
                    >
                      <span
                        className="block h-full rounded-full bg-gradient-to-r from-accent to-accent-2"
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                  </span>
                </Link>
                <div className="mt-auto flex flex-col gap-1.5 px-3 pb-3">
                  {nextEpisode && (
                    <NextEpisodeButton
                      tmdbId={entry.tmdbId}
                      season={nextEpisode.season}
                      episode={nextEpisode.episode}
                      className="border-accent/50 bg-accent-soft text-accent"
                    />
                  )}
                  <SeriesStopButton tmdbId={entry.tmdbId} stopped={isStopped} />
                </div>
                <UntrackButton tmdbId={entry.tmdbId} title={entry.title} />
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
