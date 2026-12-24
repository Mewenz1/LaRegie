"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageLoading } from "./page-loading";
import { SpaceNav } from "./space-nav";
import { SpaceSwitchPill } from "./space-switcher";
import { WatchlistBoard } from "./watchlist-board";
import type { MediaKind } from "@/lib/types";

export type WatchlistRow = {
  id: string;
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  createdAt: string;
  score: number | null;
  voteAverage: number | null;
  runtime: number | null;
};

/** Page watchlist : Films et Séries séparés, choix en bas, couleurs de l'espace et chargement au clic. */
export function WatchlistView({ kind, items }: { kind: MediaKind; items: WatchlistRow[] }) {
  const [pendingKind, setPendingKind] = useState<MediaKind | null>(null);

  // La nouvelle page est arrivée (ou les titres ont changé) : on retire l'écran de chargement.
  useEffect(() => {
    setPendingKind(null);
  }, [kind, items]);

  if (pendingKind) {
    const pendingFilm = pendingKind === "film";
    return (
      <PageLoading
        label={pendingFilm ? "Chargement des films de ta watchlist…" : "Chargement des séries de ta watchlist…"}
        tone={pendingFilm ? "film" : "tv"}
      />
    );
  }

  const isFilm = kind === "film";
  const noun = isFilm ? "film" : "série";
  const base = isFilm ? "/films" : "/series";

  return (
    <>
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
        <div className="mb-6">
          <SpaceNav kind={kind} active="watchlist" filmHref="/watchlist" tvHref="/watchlist/series" />
        </div>
        <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
          <Link href={base} className="transition-colors duration-200 hover:text-accent">
            ← Recommandations {isFilm ? "films" : "séries"}
          </Link>
        </nav>
        <p className="label mt-6 text-accent">Watchlist · {isFilm ? "films" : "séries"}</p>
        <h1 className="mt-3 max-w-2xl break-words font-display text-[clamp(2.25rem,10vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.015em]">
          Ma watchlist.
        </h1>
        <p className="mt-4 text-[15px] text-muted">
          {items.length.toLocaleString("fr-FR")} {noun}
          {items.length > 1 ? "s" : ""} à voir plus tard.
        </p>

        <section className="mt-8" aria-label={`Watchlist ${isFilm ? "films" : "séries"}`}>
          <WatchlistBoard key={kind} kind={kind} items={items} />
        </section>
      </main>

      <SpaceSwitchPill
        active={kind}
        filmHref="/watchlist"
        tvHref="/watchlist/series"
        ariaLabel="Choisir le type de la watchlist"
        activeTab="watchlist"
        onSelect={(key, e) => {
          if (key === kind) e.preventDefault();
          else setPendingKind(key);
        }}
      />
    </>
  );
}
