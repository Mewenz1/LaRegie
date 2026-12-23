"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Poster } from "./poster";
import { StarPicker } from "./star-picker";
import { formatWatchDay, watchDateKey, type AgendaDay, type AgendaEntry } from "@/lib/agenda";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";
import type { MediaKind } from "@/lib/types";

type Row = AgendaEntry;

/** Liste des titres vus, jour par jour, avec la note et la date modifiables pour chaque titre. */
export function AgendaList({ days, kind }: { days: AgendaDay<Row>[]; kind: MediaKind }) {
  const router = useRouter();
  const isFilm = kind === "film";
  const base = isFilm ? "/films" : "/series";
  const [dates, setDates] = useState<Record<number, string>>({});
  const [ratings, setRatings] = useState<Record<number, number | null>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync(kind);

  const dateOf = (entry: Row) => dates[entry.tmdbId] ?? watchDateKey(entry.watchedAt) ?? "";
  const ratingOf = (entry: Row) => (ratings[entry.tmdbId] !== undefined ? ratings[entry.tmdbId] : entry.rating);

  async function changeDate(entry: Row, date: string) {
    const previous = dateOf(entry);
    setBusyId(entry.tmdbId);
    setError(null);
    setDates((prev) => ({ ...prev, [entry.tmdbId]: date }));
    try {
      const res = await fetch("/api/entry-date", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId: entry.tmdbId, date: date || null }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Date impossible à enregistrer.");
      router.refresh();
    } catch (err) {
      setDates((prev) => ({ ...prev, [entry.tmdbId]: previous }));
      setError(err instanceof Error ? err.message : "Date impossible à enregistrer.");
    } finally {
      setBusyId(null);
    }
  }

  async function rate(entry: Row, stars: number) {
    const previous = ratingOf(entry);
    setBusyId(entry.tmdbId);
    setError(null);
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
      {days.map((day) => (
        <section key={day.date} className="overflow-hidden rounded-panel border border-line bg-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft bg-inset px-4 py-3">
            <h2 className="font-display text-[15px] uppercase leading-none tracking-wide text-muted sm:text-base">
              {formatWatchDay(day.date)}
            </h2>
            <span className="chip px-2.5 py-1 text-[10px] text-muted">
              {day.entries.length} film{day.entries.length > 1 ? "s" : ""}
            </span>
          </div>
          <ul className="divide-y divide-line-soft">
            {day.entries.map((entry) => {
              const rating = ratingOf(entry);
              return (
                <li key={entry.tmdbId} className="px-4 py-3 sm:flex sm:flex-nowrap sm:items-center sm:gap-x-3">
                  <Link
                    href={`${base}/${entry.tmdbId}`}
                    className="flex min-w-0 items-center gap-3 sm:flex-1"
                    aria-label={`Voir la fiche de ${entry.title}`}
                  >
                    <span className="block w-10 shrink-0 overflow-hidden rounded-[4px] border border-line bg-raised">
                      <span className="block aspect-[2/3]">
                        <Poster
                          title={entry.title}
                          poster={entry.poster}
                          kindLabel={isFilm ? "Film" : "Série"}
                          year={entry.year}
                          tmdbId={entry.tmdbId}
                          kind={kind}
                        />
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-display text-[15px] uppercase leading-tight text-fg transition-colors duration-200 hover:text-accent">
                        {entry.title}
                      </span>
                      <span className="label mt-1 block text-faint">{entry.year ?? "—"}</span>
                    </span>
                  </Link>
                  <div className="mt-2 flex flex-col gap-2 pl-[52px] sm:mt-0 sm:flex-row sm:items-center sm:gap-3 sm:pl-0">
                    <StarPicker
                      value={(rating ?? 0) / 2}
                      disabled={busyId === entry.tmdbId}
                      onSelect={(n) => void rate(entry, n)}
                      label={`Changer la note de ${entry.title}`}
                      size="sm"
                    />
                    <label className="hidden shrink-0 items-center gap-2 text-[11px] text-muted sm:flex">
                      <span className="sr-only">Jour de visionnage de {entry.title}</span>
                      <span aria-hidden="true" className="hidden sm:inline">
                        Vu le
                      </span>
                      <input
                        type="date"
                        value={dateOf(entry)}
                        disabled={busyId === entry.tmdbId}
                        onChange={(e) => void changeDate(entry, e.target.value)}
                        aria-label={`Jour de visionnage de ${entry.title}`}
                        className="rounded-[4px] border border-line bg-inset px-2 py-1.5 text-xs tabular-nums text-fg disabled:opacity-60"
                      />
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
