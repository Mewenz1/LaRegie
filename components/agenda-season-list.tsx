"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Poster } from "./poster";
import { StarPicker } from "./star-picker";
import { formatWatchWeek, watchDateKey, type AgendaSeason, type AgendaWeek } from "@/lib/agenda";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";

type Row = AgendaSeason;

const PAGE_SIZE = 10;

/** Agenda des séries : une semaine par groupe (lundi → dimanche), une ligne par saison datée. */
export function AgendaSeasonList({ weeks: allWeeks }: { weeks: AgendaWeek<Row>[] }) {
  const router = useRouter();
  const [visible, setVisible] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const weeks = allWeeks.slice(0, visible);
  const hasMore = visible < allWeeks.length;
  const [dates, setDates] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, number | null>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync("tv");

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible((v) => Math.min(v + PAGE_SIZE, allWeeks.length));
        }
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, allWeeks.length, visible]);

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

  async function clearRating(row: Row) {
    const key = keyOf(row);
    const previous = ratingOf(row);
    setBusyKey(key);
    setError(null);
    setRatings((prev) => ({ ...prev, [key]: null }));
    try {
      const res = await fetch("/api/season-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId: row.tmdbId, season: row.season, stars: null }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Note impossible à retirer.");
      schedule();
      router.refresh();
    } catch (err) {
      setRatings((prev) => ({ ...prev, [key]: previous }));
      setError(err instanceof Error ? err.message : "Note impossible à retirer.");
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
    <div className="space-y-5">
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
        <section
          key={week.start}
          className="overflow-hidden rounded-panel border border-line bg-panel"
          aria-label={formatWatchWeek(week.start, week.end)}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft bg-inset px-4 py-3">
            <h2 className="font-display text-[15px] uppercase leading-none tracking-wide text-muted sm:text-base">
              {formatWatchWeek(week.start, week.end)}
            </h2>
            <span className="chip px-2.5 py-1 text-[10px] text-muted">
              {week.entries.length} saison{week.entries.length > 1 ? "s" : ""}
            </span>
          </div>
          <ul className="divide-y divide-line-soft">
            {week.entries.map((row) => {
              const key = keyOf(row);
              const rating = ratingOf(row);
              const label = `Saison ${row.season} de ${row.title}`;
              return (
                <li
                  key={key}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap"
                >
                  <Link
                    href={`/series/${row.tmdbId}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                    aria-label={`Voir la fiche de ${row.title}`}
                  >
                    <span className="block w-12 shrink-0 overflow-hidden rounded-[4px] border border-line bg-raised">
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
                      <span className="block truncate font-display text-[15px] uppercase leading-tight text-fg transition-colors duration-200 hover:text-accent">
                        {label}
                      </span>
                      <span className="label mt-1 block text-faint">{row.year ?? "—"}</span>
                    </span>
                  </Link>
                  <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 pl-[60px] sm:w-auto sm:shrink-0 sm:justify-end sm:pl-0">
                    <span className="flex items-center gap-1">
                      <StarPicker
                        value={(rating ?? 0) / 2}
                        disabled={busyKey === key}
                        onSelect={(n) => void rate(row, n)}
                        label={`Changer la note de la saison ${row.season} de ${row.title}`}
                        size="sm"
                      />
                      {rating != null && (
                        <button
                          type="button"
                          disabled={busyKey === key}
                          onClick={() => void clearRating(row)}
                          aria-label={`Retirer la note de la saison ${row.season} de ${row.title}`}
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
      {hasMore && (
        <div ref={sentinelRef} className="flex justify-center py-4">
          <button
            type="button"
            onClick={() => setVisible((v) => Math.min(v + PAGE_SIZE, allWeeks.length))}
            className="chip px-4 py-2 text-[12px]"
          >
            Afficher plus de semaines
          </button>
        </div>
      )}
    </div>
  );
}
