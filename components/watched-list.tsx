"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Poster } from "./poster";
import { StarPicker } from "./star-picker";
import { FavoriteButton } from "./favorite-button";
import { TicketIcon } from "./ticket-icon";
import { UntrackButton } from "./untrack-button";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";
import type { EnrichedTitle, MediaKind } from "@/lib/types";

/** Grille des titres vus : fiche détaillée et note modifiable aux étoiles. */
export function WatchedList({ entries, kind = "film" }: { entries: EnrichedTitle[]; kind?: MediaKind }) {
  const router = useRouter();
  const isFilm = kind === "film";
  const base = isFilm ? "/films" : "/series";
  const [ratings, setRatings] = useState<Record<number, number | null>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [removedIds, setRemovedIds] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync(kind);

  const ratingOf = (entry: EnrichedTitle) =>
    ratings[entry.tmdbId] !== undefined ? ratings[entry.tmdbId] : entry.rating;

  async function removeWatched(entry: EnrichedTitle) {
    const confirmed = window.confirm(
      `Retirer « ${entry.title} » de tes ${isFilm ? "films vus" : "séries vues"} ? Sa note sera aussi supprimée.`,
    );
    if (!confirmed) return;
    setBusyId(entry.tmdbId);
    setError(null);
    try {
      const res = await fetch("/api/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId: entry.tmdbId, seen: false }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Retrait impossible.");
      setRemovedIds((prev) => [...prev, entry.tmdbId]);
      schedule();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retrait impossible.");
    } finally {
      setBusyId(null);
    }
  }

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
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {entries.filter((entry) => !removedIds.includes(entry.tmdbId)).map((entry) => {
          const rating = ratingOf(entry);
          return (
            <li key={entry.tmdbId}>
              <article className="suggestion-card group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-panel">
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
                      tmdbId={entry.tmdbId}
                      kind={kind}
                    />
                  </span>
                  <span className="block px-3 pb-2 pt-3">
                    <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                      {entry.title}
                    </span>
                    <span className="label mt-1.5 block text-faint">
                      {[entry.year, entry.genres[0]].filter(Boolean).join(" · ") || "—"}
                    </span>
                    {(entry.rewatchCount ?? 0) > 0 && (
                      <span className="mt-1.5 inline-block rounded-pill bg-accent-soft px-2 py-0.5 text-[10px] font-semibold tabular-nums text-accent">
                        Vu {(entry.rewatchCount ?? 0) + 1} fois
                      </span>
                    )}
                    {isFilm && entry.cinema && (
                      <span className="mt-1.5 flex w-fit items-center gap-1 rounded-pill bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
                        <TicketIcon className="h-3 w-3" />
                        Au cinéma
                      </span>
                    )}
                  </span>
                </Link>
                <FavoriteButton
                  kind={kind}
                  tmdbId={entry.tmdbId}
                  initialFavorite={Boolean(entry.favorite)}
                  compact
                  className="absolute left-2 top-2 z-10"
                />
                {isFilm ? (<>
                <button
                  type="button"
                  disabled={busyId === entry.tmdbId}
                  onClick={() => void removeWatched(entry)}
                  aria-label={`Retirer ${entry.title} de mes ${isFilm ? "films vus" : "séries vues"}`}
                  title="Retirer des vus"
                  className="watched-eye absolute right-2 top-2 z-10 grid h-8 w-8 cursor-pointer place-items-center focus-visible:outline-offset-2 disabled:opacity-60"
                >
                  <svg viewBox="0 0 24 24" className="eye-open h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <svg viewBox="0 0 24 24" className="eye-closed h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.5 10c3 4.2 6.2 6.3 9.5 6.3s6.5-2.1 9.5-6.3" />
                    <path d="M5.2 13.5 3.5 15.8M9 15.8l-.7 2.9M15 15.8l.7 2.9M18.8 13.5l1.7 2.3M12 16.3v2.9" />
                  </svg>
                </button>
                </>) : (
                  <div className="absolute right-2 top-2 z-10">
                    <UntrackButton tmdbId={entry.tmdbId} title={entry.title} />
                  </div>
                )}
                <div className="hidden border-t border-line-soft px-3 pb-3 pt-2 sm:flex sm:items-center sm:justify-between sm:gap-2">
                  <span className="label text-faint">Ma note</span>
                  <StarPicker
                    value={(rating ?? 0) / 2}
                    disabled={busyId === entry.tmdbId}
                    onSelect={(n) => void rate(entry, n)}
                    label={`Changer la note de ${entry.title}`}
                    size="sm"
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
