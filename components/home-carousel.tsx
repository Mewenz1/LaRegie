import Link from "next/link";
import type { CSSProperties } from "react";
import type { HomePick } from "@/lib/tmdb";

function HomeCard({
  item,
  base,
  hidden,
}: {
  item: HomePick;
  base: string;
  hidden: boolean;
}) {
  return (
    <Link
      href={`${base}/${item.tmdbId}`}
      tabIndex={hidden ? -1 : undefined}
      className="group/card block w-24 shrink-0 sm:w-28"
      aria-label={`${item.title}${item.year ? ` (${item.year})` : ""}`}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-card border border-line bg-raised transition-colors duration-200 group-hover/card:border-accent">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.poster}
          alt={item.title}
          title={item.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-[1.04]"
        />
        {item.voteAverage > 0 && (
          <span className="poster-badge absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
            {item.voteAverage.toLocaleString("fr-FR", {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}
          </span>
        )}
      </div>
      <p
        className="mt-1.5 truncate text-[11px] font-semibold text-fg transition-colors duration-200 group-hover/card:text-accent"
        title={item.title}
      >
        {item.title}
      </p>
      {item.year && <p className="text-[10px] text-faint">{item.year}</p>}
    </Link>
  );
}

/** Petit carrousel qui défile sur l'accueil : nouveautés et titres anciens bien notés, mélangés chaque jour. */
export function HomeCarousel({ kind, data }: { kind: "film" | "tv"; data: HomePick[] }) {
  if (data.length === 0) return null;
  const isFilm = kind === "film";
  const copies = data.length < 9 ? 4 : 2;
  const base = isFilm ? "/films" : "/series";
  const headingId = `accueil-carrousel-${kind}`;

  return (
    <section aria-labelledby={headingId} className="border-t border-line pt-8">
      <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
        {isFilm ? "Espace films" : "Espace séries"}
      </p>
      <h2
        id={headingId}
        className="mt-2 font-display text-[clamp(1.75rem,4vw,2.5rem)] uppercase leading-none"
      >
        {isFilm ? "Films du jour recommandés" : "Séries du jour recommandées"}
      </h2>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-muted">
        Nouveautés et titres anciens bien notés, mélangés et renouvelés chaque jour.
      </p>

      <div className="mt-5 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]">
        <div
          className="home-marquee"
          data-copies={copies}
          style={{ "--marquee-duration": `${Math.max(26, data.length * 3)}s` } as CSSProperties}
        >
          {Array.from({ length: copies }, (_, copy) => (
            <div
              key={copy}
              className="flex shrink-0 gap-3 pr-3"
              aria-hidden={copy > 0 ? "true" : undefined}
            >
              {data.map((item) => (
                <HomeCard key={`${copy}-${item.tmdbId}`} item={item} base={base} hidden={copy > 0} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
