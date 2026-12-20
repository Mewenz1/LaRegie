"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import type { HomePick, HomePicks } from "@/lib/tmdb";

type CatKey = keyof HomePicks;

const CATEGORIES: { key: CatKey; film: string; tv: string }[] = [
  { key: "day", film: "Du jour", tv: "Du jour" },
  { key: "fresh", film: "Nouveautés bien notées", tv: "Nouveautés bien notées" },
  { key: "old", film: "Films anciens bien notés", tv: "Séries anciennes bien notées" },
];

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

/** Petit carrousel qui défile sur l'accueil, avec choix de la sélection. */
export function HomeCarousel({ kind, data }: { kind: "film" | "tv"; data: HomePicks }) {
  const isFilm = kind === "film";
  const tabs = CATEGORIES.filter((c) => (data[c.key]?.length ?? 0) > 0);
  const [selected, setSelected] = useState<CatKey>("day");
  const active = tabs.find((t) => t.key === selected) ?? tabs[0];
  if (!active) return null;

  const items = data[active.key] ?? [];
  const copies = items.length < 9 ? 4 : 2;
  const base = isFilm ? "/films" : "/series";
  const headingId = `accueil-carrousel-${kind}`;

  return (
    <section aria-labelledby={headingId} className="border-t border-line pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
            {isFilm ? "Espace films" : "Espace séries"}
          </p>
          <h2
            id={headingId}
            className="mt-2 font-display text-[clamp(1.75rem,4vw,2.5rem)] uppercase leading-none"
          >
            {isFilm ? "Films du jour recommandés" : "Séries du jour recommandées"}
          </h2>
        </div>
        {tabs.length > 1 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Changer la sélection">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelected(t.key)}
                aria-pressed={t.key === active.key}
                className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${
                  t.key === active.key ? "chip chip-active" : "chip"
                }`}
              >
                {t[isFilm ? "film" : "tv"]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]">
        <div
          key={active.key}
          className="home-marquee"
          data-copies={copies}
          style={{ "--marquee-duration": `${Math.max(26, items.length * 3)}s` } as CSSProperties}
        >
          {Array.from({ length: copies }, (_, copy) => (
            <div
              key={copy}
              className="flex shrink-0 gap-3 pr-3"
              aria-hidden={copy > 0 ? "true" : undefined}
            >
              {items.map((item) => (
                <HomeCard key={`${copy}-${item.tmdbId}`} item={item} base={base} hidden={copy > 0} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
