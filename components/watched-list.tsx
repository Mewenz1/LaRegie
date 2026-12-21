"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Poster } from "./poster";
import { StarPicker } from "./star-picker";
import { formatNote10 } from "@/lib/film-analysis";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";
import type { EnrichedTitle, MediaKind } from "@/lib/types";

/** Grille des titres vus : fiche détaillée et note modifiable aux étoiles. */
export function WatchedList({ entries, kind = "film" }: { entries: EnrichedTitle[]; kind?: MediaKind }) {
  const router = useRouter();
  const isFilm = kind === "film";
  const base = isFilm ? "/films" : "/series";
  const [ratings, setRatings] = useState<Record<number, number | null>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync(kind);

  const ratingOf = (entry: EnrichedTitle) =>
    ratings[entry.tmdbId] !== undefined ? ratings[entry.tmdbId] : entry.rating;

  async function rate(entry: EnrichedTitle, stars: number) {
    setBusyId(entry.tmdbId);
    setError(null);
    const previous = ratingOf(entry);
    setRatings((prev) => ({ ...prev, [entry.tmdbId]: stars * 2 }));
    try {
      const res = await fetch("/api/entry-rating", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId: entry.tmdbId, stars }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Note impossible à enregistrer.");
      schedule();
      router.refresh();
    } catch (err) {
      setRatings((prev) => ({ ...prev, [entry.tmdbId]: previous }));
      setError(err instanceof Error ? err.message : "Note impossible à enregistrer.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
      {syncing && (
        <p className="text-xs text-muted" role="status">
          {SYNC_LABEL}
        </p>
      )}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {entries.map((entry) => {
          const rating = ratingOf(entry);
          return (
            <li key={entry.tmdbId}>
              <article className="suggestion-card group flex h-full flex-col overflow-hidden rounded-card border border-line bg-panel">
                <Link
                  href={`${base}/${entry.tmdbId}`}
                  className="block flex-1"
                  aria-label={`Voir la fiche de ${entry.title}`}
                >
                  <span className="relative block aspect-[2/3] overflow-hidden bg-raised">
                    <Poster
                      title={entry.title}
                      poster={entry.poster}
                      kindLabel={isFilm ? "Film" : "Série"}
                      year={entry.year}
                    />
                    {rating != null && (
                      <span className="poster-badge label absolute right-2 top-2 rounded-full px-2 py-[4px] text-[10px]">
                        {formatNote10(rating)}
                      </span>
                    )}
                  </span>
                  <span className="block px-3 pb-2 pt-3">
                    <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                      {entry.title}
                    </span>
                    <span className="label mt-1.5 block text-faint">
                      {[entry.year, entry.genres[0]].filter(Boolean).join(" · ") || "—"}
                    </span>
                  </span>
                </Link>
                <div className="hidden border-t border-line-soft px-3 pb-3 pt-2 sm:flex sm:items-center sm:justify-between sm:gap-2">
                  <span className="label text-faint">Ma note</span>
                  <StarPicker
                    value={(rating ?? 0) / 2}
                    disabled={busyId === entry.tmdbId}
                    onSelect={(n) => void rate(entry, n)}
                    label={`Changer la note de ${entry.title}`}
                    sizeClass="text-base"
                  />
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
