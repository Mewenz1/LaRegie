"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePosterMap } from "./poster-overrides";
import { effectivePoster } from "@/lib/poster-key";
import type { HomePick } from "@/lib/tmdb";

function HomeCard({
  item,
  base,
  hidden,
  kind,
}: {
  item: HomePick;
  base: string;
  hidden: boolean;
  kind: "film" | "tv";
}) {
  const posterMap = usePosterMap();
  const poster = effectivePoster(posterMap, kind, item.tmdbId, item.poster);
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
          src={poster ?? item.poster ?? ""}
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

function Arrow({ direction, onClick }: { direction: "left" | "right"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direction === "left" ? "Faire défiler vers la gauche" : "Faire défiler vers la droite"}
      className={`absolute top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-panel-solid/90 text-fg shadow-lg backdrop-blur transition-colors duration-200 hover:border-accent hover:text-accent ${
        direction === "left" ? "left-1 sm:left-0" : "right-1 sm:right-0"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {direction === "left" ? <path d="M15 6l-6 6 6 6" /> : <path d="M9 6l6 6-6 6" />}
      </svg>
    </button>
  );
}

/**
 * Carrousel de l'accueil. « picks » : nouveautés et titres anciens bien notés,
 * mélangés chaque jour. « now-playing » : films actuellement en salle en France.
 * Même défilement automatique en boucle dans les deux cas.
 */
export function HomeCarousel({
  kind,
  data,
  variant = "picks",
}: {
  kind: "film" | "tv";
  data: HomePick[];
  variant?: "picks" | "now-playing";
}) {
  const isFilm = kind === "film";
  const nowPlaying = variant === "now-playing";
  const base = isFilm ? "/films" : "/series";
  const headingId = `accueil-carrousel-${kind}-${variant}`;
  const scrollRef = useRef<HTMLDivElement>(null);

  // Défilement automatique en JavaScript (fonctionne même si l'animation CSS est coupée).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || data.length === 0) return;
    let raf = 0;
    let last = performance.now();
    let paused = false;
    // Position en décimal : le navigateur arrondit scrollLeft à l'entier, donc on accumule à part.
    let pos = el.scrollLeft;
    const pause = () => {
      paused = true;
    };
    const resume = () => {
      paused = false;
    };
    el.addEventListener("pointerenter", pause);
    el.addEventListener("pointerleave", resume);
    el.addEventListener("touchstart", pause, { passive: true });
    el.addEventListener("touchend", resume);
    el.addEventListener("touchcancel", resume);
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const half = el.scrollWidth / 2;
      if (paused || Math.abs(el.scrollLeft - pos) > 1.5) {
        pos = el.scrollLeft;
      } else if (half > el.clientWidth) {
        pos += (28 * dt) / 1000;
        if (pos >= half) pos -= half;
        el.scrollLeft = pos;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerenter", pause);
      el.removeEventListener("pointerleave", resume);
      el.removeEventListener("touchstart", pause);
      el.removeEventListener("touchend", resume);
      el.removeEventListener("touchcancel", resume);
    };
  }, [data.length]);

  if (data.length === 0) return null;

  function scroll(direction: "left" | "right") {
    const el = scrollRef.current;
    if (!el) return;
    const half = el.scrollWidth / 2;
    const amount = Math.max(220, Math.min(el.clientWidth * 0.8, 480));
    if (direction === "left") {
      if (el.scrollLeft <= 1) el.scrollLeft = Math.max(0, half - 1);
      el.scrollBy({ left: -amount, behavior: "smooth" });
    } else {
      if (el.scrollLeft >= half - 1) el.scrollLeft = Math.max(0, el.scrollLeft - half);
      el.scrollBy({ left: amount, behavior: "smooth" });
    }
  }

  return (
    <section aria-labelledby={headingId} className="border-t border-line pt-8">
      <p className={`label ${isFilm ? "text-accent" : "text-accent-2"}`}>
        {nowPlaying ? "Au cinéma" : isFilm ? "Espace films" : "Espace séries"}
      </p>
      <h2
        id={headingId}
        className="mt-2 font-display text-[clamp(1.75rem,4vw,2.5rem)] uppercase leading-none"
      >
        {nowPlaying ? "Actuellement en salle" : isFilm ? "Films du jour recommandés" : "Séries du jour recommandées"}
      </h2>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-muted">
        {nowPlaying
          ? "Les films à l'affiche en France en ce moment."
          : "Nouveautés et titres anciens bien notés, mélangés et renouvelés chaque jour."}
      </p>

      <div className="relative mt-5">
        <Arrow direction="left" onClick={() => scroll("left")} />
        <div
          ref={scrollRef}
          className="home-scroll [mask-image:linear-gradient(90deg,transparent,#000_5%,#000_95%,transparent)]"
        >
          <div className="flex w-max">
            {[0, 1].map((copy) => (
              <div
                key={copy}
                className="flex shrink-0 gap-3 pr-3"
                aria-hidden={copy > 0 ? "true" : undefined}
              >
                {data.map((item) => (
                  <HomeCard key={`${copy}-${item.tmdbId}`} item={item} base={base} hidden={copy > 0} kind={kind} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <Arrow direction="right" onClick={() => scroll("right")} />
      </div>
    </section>
  );
}
