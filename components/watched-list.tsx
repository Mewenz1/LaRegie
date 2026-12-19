import Link from "next/link";
import { Poster } from "./poster";
import { formatNote10 } from "@/lib/film-analysis";
import type { EnrichedTitle, MediaKind } from "@/lib/types";

/** Grille des titres vus : chaque carte de film ouvre la fiche du film. */
export function WatchedList({ entries, kind = "film" }: { entries: EnrichedTitle[]; kind?: MediaKind }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {entries.map((entry) => {
        const body = (
          <>
            <span className="relative block aspect-[2/3] overflow-hidden bg-raised">
              <Poster
                title={entry.title}
                poster={entry.poster}
                kindLabel={kind === "film" ? "Film" : "Série"}
                year={entry.year}
              />
              {entry.rating != null && (
                <span className="poster-badge label absolute right-2 top-2 rounded-full px-2 py-[4px] text-[10px]">
                  {formatNote10(entry.rating)}
                </span>
              )}
            </span>
            <span className="block px-3 pb-4 pt-3">
              <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                {entry.title}
              </span>
              <span className="label mt-1.5 block text-faint">
                {[entry.year, entry.genres[0]].filter(Boolean).join(" · ") || "—"}
              </span>
            </span>
          </>
        );
        return (
          <li key={entry.tmdbId}>
            {kind === "film" ? (
              <Link
                href={`/films/${entry.tmdbId}`}
                className="suggestion-card group block overflow-hidden rounded-card border border-line bg-panel"
                aria-label={`Voir la fiche de ${entry.title}`}
              >
                {body}
              </Link>
            ) : (
              <div className="suggestion-card group overflow-hidden rounded-card border border-line bg-panel">
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
