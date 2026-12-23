"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StarPicker } from "./star-picker";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";

export type SeasonRatingRow = {
  number: number;
  year: number | null;
  airDate: string | null;
  upcoming: boolean;
  rating: number | null;
  watchedAt: string | null;
};

const LONG_DATE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function formatReleaseDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return LONG_DATE.format(date);
}

/** Notes et dates de fin par saison d'une série. La note de la série est leur moyenne. */
export function SeasonRatings({
  tmdbId,
  title,
  seasons,
}: {
  tmdbId: number;
  title: string;
  seasons: SeasonRatingRow[];
}) {
  const router = useRouter();
  const [ratings, setRatings] = useState<Record<number, number | null>>({});
  const [dates, setDates] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync("tv");

  useEffect(() => {
    setRatings({});
    setDates({});
  }, [tmdbId]);

  const ratingOf = (s: SeasonRatingRow) => (ratings[s.number] !== undefined ? ratings[s.number] : s.rating);
  const dateOf = (s: SeasonRatingRow) => dates[s.number] ?? (s.watchedAt ? s.watchedAt.slice(0, 10) : "");

  async function save(season: number, body: { stars?: number | null; date?: string | null }) {
    setBusy(season);
    setError(null);
    try {
      const res = await fetch("/api/season-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId, season, ...body }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
      if ("stars" in body) schedule();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function rate(s: SeasonRatingRow, stars: number) {
    const previous = ratingOf(s);
    setRatings((prev) => ({ ...prev, [s.number]: stars * 2 }));
    await save(s.number, { stars });
    // En cas d'erreur, on revient à l'ancienne valeur au prochain rendu serveur.
    if (previous === null) setRatings((prev) => ({ ...prev, [s.number]: prev[s.number] ?? previous }));
  }

  async function clearRating(s: SeasonRatingRow) {
    setRatings((prev) => ({ ...prev, [s.number]: null }));
    await save(s.number, { stars: null });
  }

  async function changeDate(s: SeasonRatingRow, date: string) {
    const previous = dateOf(s);
    setDates((prev) => ({ ...prev, [s.number]: date }));
    await save(s.number, { date: date || null });
    if (!date) setDates((prev) => ({ ...prev, [s.number]: previous }));
  }

  if (!seasons.length) return null;

  return (
    <section aria-labelledby="saisons">
      <h2 id="saisons" className="label text-faint">
        Saisons
      </h2>
      <p className="mt-1 text-[11px] text-faint">
        Note chaque saison et indique le jour où tu l&apos;as finie. La note de {title} est la moyenne des saisons notées.
      </p>
      <ul className="mt-3 divide-y divide-line-soft rounded-card border border-line bg-panel">
        {seasons.map((s) => {
          const rating = ratingOf(s);
          const isBusy = busy === s.number;
          return (
            <li
              key={s.number}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[16px] uppercase leading-tight text-fg">
                  Saison {s.number}
                </span>
                {s.upcoming ? (
                  <span className="mt-0.5 block text-[11px] text-accent">
                    {s.airDate ? `Sortie le ${formatReleaseDate(s.airDate)}` : "Date de sortie à venir"}
                  </span>
                ) : (
                  s.year && <span className="label mt-0.5 block text-faint">{s.year}</span>
                )}
              </span>
              {!s.upcoming && (
                <>
                  <span className="flex items-center gap-1">
                    <StarPicker
                      value={(rating ?? 0) / 2}
                      disabled={isBusy}
                      onSelect={(n) => void rate(s, n)}
                      label={`Note de la saison ${s.number} de ${title}`}
                      size="sm"
                    />
                    {rating != null && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void clearRating(s)}
                        aria-label={`Retirer la note de la saison ${s.number} de ${title}`}
                        title="Retirer la note"
                        className="rounded-full px-1.5 py-0.5 text-[11px] text-faint transition-colors duration-200 hover:text-accent-2 disabled:opacity-50"
                      >
                        ×
                      </button>
                    )}
                  </span>
                  <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted">
                    <span aria-hidden="true">Finie le</span>
                    <input
                      type="date"
                      value={dateOf(s)}
                      disabled={isBusy}
                      onChange={(e) => void changeDate(s, e.target.value)}
                      aria-label={`Jour de fin de la saison ${s.number} de ${title}`}
                      className="rounded-[4px] border border-line bg-inset px-2 py-1.5 text-xs tabular-nums text-fg disabled:opacity-60"
                    />
                  </label>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {syncing && (
        <p className="mt-2 text-[11px] text-faint" role="status">
          {SYNC_LABEL}
        </p>
      )}
      {error && (
        <p className="mt-2 text-[11px] text-accent-2" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
