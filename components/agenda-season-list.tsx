"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Poster } from "./poster";
import { StarPicker } from "./star-picker";
import { formatWatchWeek, watchDateKey, type AgendaSeason, type AgendaWeek } from "@/lib/agenda";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";

type Row = AgendaSeason;

/** Agenda des séries : une semaine par groupe (lundi → dimanche), une ligne par saison datée. */
export function AgendaSeasonList({ weeks }: { weeks: AgendaWeek<Row>[] }) {
  const router = useRouter();
  const [dates, setDates] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, number | null>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync("tv");

  const keyOf = (row: Row) => `${row.tmdbId}-${row.season}`;
  const dateOf = (row: Row) => dates[keyOf(row)] ?? watchDateKey(row.watchedAt) ?? "";
  const ratingOf = (row: Row) => (ratings[keyOf(row)] !== undefined ? ratings[keyOf(row)] : row.rating);

  async function changeDate(row: Row, date: string) {
    const key = keyOf(row);
    const previous = dateOf(row);
    setBusyKey(key);
    setError(null);
    setDates((prev) => ({ ...prev, [key]: date }));
    try {
      const res = await fetch("/api/season-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId: row.tmdbId, season: row.season, date: date || null }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Date impossible à enregistrer.");
      router.refresh();
    } catch (err) {
      setDates((prev) => ({ ...prev, [key]: previous }));
      setError(err instanceof Error ? err.message : "Date impossible à enregistrer.");
    } finally {
      setBusyKey(null);
    }
  }

  async function rate(row: Row, stars: number) {
    const key = keyOf(row);
    const previous = ratingOf(row);
    setBusyKey(key);
    setError(null);
    setRatings((prev) => ({ ...prev, [key]: stars * 2 }));
    try {
      const res = await fetch("/api/season-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId: row.tmdbId, season: row.season, stars }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Note impossible à enregistrer.");
      schedule();
      router.refresh();
    } catch (err) {
      setRatings((prev) => ({ ...prev, [key]: previous }));
      setError(err instanceof Error ? err.message : "Note impossible à enregistrer.");
    } finally {
      setBusyKey(null);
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
      {weeks.map((week) => (
        <section key={week.start} className="rounded-card border border-line bg-panel">
          <h2 className="border-b border-line-soft px-4 py-3 font-display text-lg uppercase tracking-wide text-fg">
            {formatWatchWeek(week.start, week.end)}
          </h2>
          <ul className="divide-y divide-line-soft">
            {week.entries.map((row) => {
              const key = keyOf(row);
              const rating = ratingOf(row);
              const label = `Saison ${row.season} de ${row.title}`;
              return (
                <li key={key} className="px-4 py-3 sm:flex sm:flex-nowrap sm:items-center sm:gap-x-3">
                  <Link
                    href={`/series/${row.tmdbId}`}
                    className="flex min-w-0 items-center gap-3 sm:flex-1"
                    aria-label={`Voir la fiche de ${row.title}`}
                  >
                    <span className="block w-10 shrink-0 overflow-hidden rounded-[4px] border border-line bg-raised">
                      <span className="block aspect-[2/3]">
                        <Poster
                          title={row.title}
                          poster={row.poster}
                          kindLabel="Série"
                          year={row.year}
                          tmdbId={row.tmdbId}
                          kind="tv"
                        />
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 hover:text-accent">
                        {label}
                      </span>
                      <span className="label mt-1 block text-faint">{row.year ?? "—"}</span>
                    </span>
                  </Link>
                  <div className="mt-2 flex flex-col gap-2 pl-[52px] sm:mt-0 sm:flex-row sm:items-center sm:gap-3 sm:pl-0">
                    <StarPicker
                      value={(rating ?? 0) / 2}
                      disabled={busyKey === key}
                      onSelect={(n) => void rate(row, n)}
                      label={`Changer la note de la saison ${row.season} de ${row.title}`}
                      size="sm"
                    />
                    <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted">
                      <span aria-hidden="true">Finie le</span>
                      <input
                        type="date"
                        value={dateOf(row)}
                        disabled={busyKey === key}
                        onChange={(e) => void changeDate(row, e.target.value)}
                        aria-label={`Jour de fin de la saison ${row.season} de ${row.title}`}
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
