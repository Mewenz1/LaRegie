"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Poster } from "./poster";
import { formatNote10 } from "@/lib/film-analysis";
import { formatWatchDay, watchDateKey, type AgendaDay, type AgendaEntry } from "@/lib/agenda";
import type { MediaKind } from "@/lib/types";

type Row = AgendaEntry;

/** Liste des titres vus, jour par jour, avec la date modifiable pour chaque titre. */
export function AgendaList({ days, kind }: { days: AgendaDay<Row>[]; kind: MediaKind }) {
  const router = useRouter();
  const isFilm = kind === "film";
  const base = isFilm ? "/films" : "/series";
  const [dates, setDates] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dateOf = (entry: Row) => dates[entry.tmdbId] ?? watchDateKey(entry.watchedAt) ?? "";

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

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
      {days.map((day) => (
        <section key={day.date} className="rounded-card border border-line bg-panel">
          <h2 className="border-b border-line-soft px-4 py-3 font-display text-lg uppercase tracking-wide text-fg">
            {formatWatchDay(day.date)}
          </h2>
          <ul className="divide-y divide-line-soft">
            {day.entries.map((entry) => (
              <li key={entry.tmdbId} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                <Link
                  href={`${base}/${entry.tmdbId}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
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
                    <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 hover:text-accent">
                      {entry.title}
                    </span>
                    <span className="label mt-1 block text-faint">
                      {[entry.year, entry.rating != null ? formatNote10(entry.rating) : null].filter(Boolean).join(" · ") ||
                        "—"}
                    </span>
                  </span>
                </Link>
                <label className="flex shrink-0 items-center gap-2 text-[11px] text-muted">
                  <span className="sr-only">Jour de visionnage de {entry.title}</span>
                  <span aria-hidden="true" className="hidden sm:inline">
                    Vu le
                  </span>
                  <input
                    type="date"
                    value={dateOf(entry).slice(0, 10)}
                    disabled={busyId === entry.tmdbId}
                    onChange={(e) => void changeDate(entry, e.target.value)}
                    aria-label={`Jour de visionnage de ${entry.title}`}
                    className="rounded-[4px] border border-line bg-inset px-2 py-1.5 text-xs tabular-nums text-fg disabled:opacity-60"
                  />
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
