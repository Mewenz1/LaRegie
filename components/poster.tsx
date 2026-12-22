"use client";

import { usePoster } from "./poster-overrides";
import type { MediaKind } from "@/lib/types";

type Props = {
  title: string;
  poster: string | null;
  kindLabel?: string;
  year?: number | null;
  className?: string;
  tmdbId?: number;
  kind?: MediaKind;
};

/** Affiche 2:3. Sans affiche TMDB, on dessine une couverture typographique sobre. */
export function Poster({ title, poster, kindLabel, year, className = "", tmdbId, kind }: Props) {
  const src = usePoster(kind, tmdbId, poster);
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={`Affiche de ${title}`}
        loading="lazy"
        className={`poster-media h-full w-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`poster-fallback h-full w-full flex-col items-center justify-center px-4 pb-14 pt-10 text-center ${className}`}
      role="img"
      aria-label={`Couverture typographique de ${title}${year ? ` (${year})` : ""}`}
    >
      <span aria-hidden="true" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none font-display text-[9rem] leading-none text-fg/[0.06]">
        {title.slice(0, 1).toUpperCase()}
      </span>
      <span className="label absolute left-4 top-3.5 text-faint">
        {kindLabel ?? "La Régie"}
      </span>
      <span className="relative font-display text-[clamp(1.25rem,1.9vw,1.75rem)] uppercase leading-[1.02] tracking-[0.01em] text-fg">
        {title}
      </span>
      {year ? <span className="label relative mt-3 text-faint">{year}</span> : null}
      <span aria-hidden="true" className="absolute inset-x-6 top-[52%] h-px bg-wall" />
    </div>
  );
}
