import Link from "next/link";
import type { RatingBucket } from "@/lib/stats";

/**
 * Graphique « Notes par étoile » : une barre par note, de 0,5 à 5 étoiles.
 * Avec `hrefFor`, chaque barre mène à la liste filtrée sur cette note.
 */
export function StatsRatingChart({
  ratings,
  hrefFor,
  selected,
  ariaLabel = "Nombre de titres par note, de 0,5 à 5 étoiles",
}: {
  ratings: RatingBucket[];
  hrefFor?: (stars: number) => string;
  selected?: number | null;
  ariaLabel?: string;
}) {
  const max = Math.max(1, ...ratings.map((r) => r.count));
  return (
    <div className="rating-chart flex items-end gap-1 sm:gap-2" role="img" aria-label={ariaLabel}>
      {ratings.map((r) => {
        const label = `${r.count} titre${r.count > 1 ? "s" : ""} à ${r.stars.toLocaleString("fr-FR")} étoile${r.stars > 1 ? "s" : ""}`;
        const on = selected === r.stars;
        const bar = (
          <>
            <span className="flex h-16 w-full items-end justify-center sm:h-24">
              <span
                className={`relative w-full max-w-[18px] rounded-t-[4px] transition-[filter] duration-200 ${
                  r.count > 0 ? "rating-bar" : "bg-raised"
                } ${on ? "ring-2 ring-fg ring-offset-2 ring-offset-night" : ""}`}
                style={{ height: r.count > 0 ? `${Math.max(10, (r.count / max) * 100)}%` : "3px" }}
              >
                <span className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-line bg-panel-solid px-2 py-0.5 text-[10px] font-semibold tabular-nums text-fg opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                  {r.count}
                </span>
              </span>
            </span>
            <span className={`text-[9px] tabular-nums leading-none ${on ? "font-semibold text-fg" : "text-faint"}`}>
              {r.stars.toLocaleString("fr-FR")}
            </span>
          </>
        );
        const cellClass = "group flex min-w-0 flex-1 flex-col items-center gap-1";
        return hrefFor ? (
          <Link
            key={r.stars}
            href={hrefFor(r.stars)}
            title={label}
            aria-label={label}
            aria-current={on ? "true" : undefined}
            className={`${cellClass} rounded-sm focus-visible:outline-offset-2`}
          >
            {bar}
          </Link>
        ) : (
          <div key={r.stars} className={cellClass} title={label}>
            {bar}
          </div>
        );
      })}
    </div>
  );
}
